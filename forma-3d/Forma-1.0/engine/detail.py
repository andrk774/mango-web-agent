"""Offline detail processing for masked photographs and UV charts."""
import numpy as np
from scipy import ndimage as ndi
from PIL import Image


def fit_contour(v, faces, photo, n=640, steps=3):
    """Correct small remaining silhouette errors, without touching depth or indices."""
    from finish import centered, remap, depth_map, photo_canvas, distance, score, sample
    from refinement import surface_normals
    target = photo_canvas(photo, n)[..., 3] > .5
    if target.mean() < .02:
        return v

    def project(points):
        c, scale = centered(points[:, :2], n)
        xy = remap(points[:, :2], c, scale, n)
        mask = depth_map(xy, points[:, 2], faces, n, n) > -1e5
        return xy, scale, mask, score(mask, target)

    xy, scale, mask, current = project(v)
    if current < .68 or current >= .99995:
        return v
    target_sdf = distance(target)
    points = v
    ref = surface_normals(v, faces)
    area2 = (ref * ref).sum(1)
    sigma = max(2., n / 145)
    for _ in range(steps):
        sdf = distance(mask)
        # A signed distance on the pixel grid jumps from -1 to +1 at a boundary.
        # Sample residuals in a strip so a single off-grid pixel cannot drive the fit.
        dy, dx = np.gradient(ndi.gaussian_filter(sdf, 1.6))
        weight = np.exp(-.5 * (sdf / 2.4)**2)
        residual = np.clip(sdf - target_sdf, -n*.012, n*.012)
        grad = np.maximum(.5, np.hypot(dx, dy))
        blur = ndi.gaussian_filter(weight, sigma)
        flow = np.stack([ndi.gaussian_filter(weight * residual * d / grad, sigma) /
                         np.maximum(blur, .08) for d in (dx, dy)])
        dy, dx = np.gradient(flow, axis=(1, 2))
        peak = float(np.sqrt((dx*dx + dy*dy).sum(0)).max())
        flow *= min(.92, .54/max(peak, .001))
        delta = np.stack([sample(a, xy) for a in flow], 1)
        delta *= np.array([1., -1.], np.float32) / scale
        for factor in (1., .5, .25):
            trial = points.copy()
            trial[:, :2] += factor * delta
            # Limit total offset and reject flipped or collapsed faces.
            if np.max(np.linalg.norm(trial-v,axis=1)) * scale > n*.017:
                continue
            cross = surface_normals(trial, faces)
            if np.any((cross * ref).sum(1) < .30 * area2):
                continue
            p, scale2, newmask, quality = project(trial)
            if quality > current + 1.e-5:
                points, xy, scale, mask, current = trial, p, scale2, newmask, quality
                break
        else:
            break
    return points


def smooth_diagonals(rgb, alpha, factor):
    """Damp little stair steps along coherent edges on very small sources.
    Compute a local orientation tensor, then average along (not across) the
    edge. Leave low contrast, corners and transparent borders alone.
    """
    y = (rgb[...,0]*np.float32(.2126)+rgb[...,1]*np.float32(.7152)+rgb[...,2]*np.float32(.0722))
    dy,dx = np.gradient(ndi.gaussian_filter(y,.45*factor))
    def aggregate(q):
        return ndi.gaussian_filter(q, factor)
    a,b,c = aggregate(dx*dx),aggregate(dy*dy),aggregate(2*dx*dy)
    angle = .5*np.arctan2(c,a-b)
    coherence = np.hypot(a-b,c)/(a+b+2.)
    gain = np.clip((coherence-.30)*1.9,0,1)*np.clip((a+b-3.)/18.,0,1)
    gain *= ndi.minimum_filter(alpha,5)
    active = np.where(gain>.01)
    if not len(active[0]):return rgb
    step = np.stack([np.cos(angle[active]),-np.sin(angle[active])])*factor
    start = np.asarray(active,np.float32)
    sums = rgb[active].astype(np.float32)
    counts = np.ones(len(active[0]),np.float32)
    for radius,weight in ((.45,.87),(.9,.61),(1.35,.31)):
        for sign in (-1,1):
            q = start+step*(sign*radius)
            w = weight*ndi.map_coordinates(alpha,q,order=1,mode='nearest')
            counts += w
            for ch in range(3):
                sums[:,ch] += w*ndi.map_coordinates(rgb[...,ch],q,order=1,mode='nearest')
    orig = rgb[active].astype(np.float32)
    rgb[active] = np.rint(orig+(sums/counts[:,None]-orig)*gain[active][:,None]).clip(0,255)
    return rgb


def source_rgb(obj, limit):
    """Resample in premultiplied alpha. Add bounded local contrast to real detail."""
    w,h = obj.size
    # Avoid tiny-source bilinear staircase patterns. Cap temporary working memory.
    factor = min(4., limit / max(w,h))
    if factor > 1.01:
        obj = obj.resize((round(w*factor),round(h*factor)),Image.Resampling.LANCZOS)
    rgba = np.asarray(obj)
    a = rgba[..., 3].astype(np.float32) / 255.
    rgb = rgba[..., :3].copy()
    # Hidden pixels in a cutout often contain black or the old background.
    # Replace only the narrow transparent halo used by the interpolation.
    if a.min() < .999:
        weight = ndi.gaussian_filter(a,1.2)
        fill = (a < .5) & (weight > .001)
        for j in range(3):
            mean = ndi.gaussian_filter(rgb[..., j] * a,1.2)
            rgb[..., j][fill] = (mean[fill]/weight[fill]+.5).clip(0,255).astype(np.uint8)
        del weight,fill,mean
    if max(w,h)<320 and factor>=2.:
        rgb=smooth_diagonals(rgb,a,factor)
    y = rgb[...,0]*np.float32(.2126) + rgb[...,1]*np.float32(.7152) + rgb[...,2]*np.float32(.0722)
    base = ndi.gaussian_filter(y, max(1., min(factor,3.)*.6))
    detail = y - base
    # Suppress very weak residuals, highlights and ringing on hard boundaries.
    gain = np.clip((np.abs(detail)-.65)/2,0.,1.) * .55
    diff = np.clip(detail*gain, -9.,9.) * np.clip((a-.5)*2,0,1)
    high = ndi.maximum_filter(y,3)
    low = ndi.minimum_filter(y,3)
    diff = np.minimum(high-y,np.maximum(low-y,diff))
    for j in range(3):
        rgb[...,j] = (rgb[...,j]+diff+.5).clip(0,255).astype(np.uint8)
    return rgb


def surface_map(texture,valid):
    """Estimate tangent-space micro-relief from local contrast only.

    Input RGB has already been dilated outside charts. Fade slopes to zero
    at UV boundaries. Flat and unassigned areas encode a neutral normal.
    """
    n = len(texture)
    # On large atlases use overlapping strips wider than the Gaussian kernel.
    if n>4096:
        factor=n//4096
        texture=np.asarray(Image.fromarray(texture).resize((4096,4096),Image.Resampling.LANCZOS))
        valid=valid.reshape(4096,factor,4096,factor).all(axis=(1,3))
        n=4096
    if n<=2048:return _normals(texture,valid,n)
    out=np.empty((n,n,3),np.uint8)
    for y in range(0,n,256):
        start=max(0,y-48)
        stop=min(y+304,n)
        chunk=_normals(texture[start:stop],valid[start:stop],n)
        out[y:y+256]=chunk[y-start:y-start+min(256,n-y)]
    return out

def _normals(texture,valid,n):
    y = (texture[...,0]*np.float32(.2126/255) + texture[...,1]*np.float32(.7152/255)
         + texture[...,2]*np.float32(.0722/255))
    # Suppress broad changes in lighting and single-pixel noise.
    band = ndi.gaussian_filter(y, .8) - ndi.gaussian_filter(y, max(2.,n/460))
    dy,dx = np.gradient(band)
    mag = np.hypot(dx,dy)
    weight = ndi.minimum_filter(valid, size=5).astype(np.float32)
    weight *= np.clip((mag-.0012)/.004,0.,1.)
    # Limit steep slopes at painted edges. glTF tangent basis, positive green up.
    gain = weight * 4. / np.sqrt(1. + (mag*12.)**2)
    x = -dx * gain
    y = dy * gain
    z = 1./np.sqrt(1.+x*x+y*y)
    out = np.empty((*valid.shape,3),np.uint8)
    for j,c in enumerate((x*z,y*z,z)):
        out[...,j] = np.rint((c+1.)*127.5).clip(0,255).astype(np.uint8)
    return out
