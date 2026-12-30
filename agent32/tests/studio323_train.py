"""Train the optional auto-light regressor. No user photos or remote weights required.

Use Python 3, numpy and scikit-learn with OPENBLAS_NUM_THREADS=1.
Outputs the lightModel constant embedded in studio323.js. Training is not
performed by the app. The independent background model learns on the device.
"""
import json
import sys
import numpy as np
from sklearn.neural_network import MLPRegressor

rng = np.random.default_rng(723)
n = 16000
params = rng.uniform([-.20, -.34], [.20, .36], size=(n, 2))
b, c = params[:, :1], params[:, 1:]
# Approximate studio photos as random mixtures of diffuse surfaces and highlights.
mu = rng.uniform(.18, .82, size=(n, 4))
mix = rng.choice(4, size=(n, 256), p=[.51, .29, .13, .07])
base = np.take_along_axis(mu, mix, axis=1) + .085 * rng.normal(size=mix.shape)
base = (base - np.mean(base, axis=1, keepdims=True)) / np.std(base, axis=1, keepdims=True)
base = np.clip(rng.normal(.51, .055, size=(n,1)) + base*rng.normal(.215,.023,size=(n,1)),0,1)
damaged = np.clip(.5 + (base-.5-b) / (1+c),0,1)
features = np.quantile(damaged, [.02,.10,.25,.50,.75,.90,.98], axis=1).T*2-1
target = params*np.array([5.,2.5])
model = MLPRegressor(hidden_layer_sizes=(10,),activation="tanh",solver="adam",
                     max_iter=200,early_stopping=True,random_state=174)
model.fit(features[:-1000],target[:-1000])
weights = [np.round(a,6).tolist() for a in [model.coefs_[0], model.intercepts_[0],
                                             model.coefs_[1], model.intercepts_[1]]]
pred = model.predict(features[-1000:])/np.array([5.,2.5])
loss = np.abs(pred-params[-1000:]).mean(axis=0)
print("Held-out synthetic mean absolute error",loss, file=sys.stderr)
assert np.all(loss < [.08,.16])
print('const lightModel='+json.dumps(weights,separators=(',',':'))+';')
