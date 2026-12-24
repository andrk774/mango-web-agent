import java.io.File;
import javax.imageio.ImageIO;
import com.google.zxing.*;
import com.google.zxing.qrcode.QRCodeReader;
import com.google.zxing.common.HybridBinarizer;
class CheckQR {
 public static void main(String[] args) throws Exception {
   var img=ImageIO.read(new File(args[0]));
   var width=img.getWidth();
   var height=img.getHeight();
   byte[] luminance=new byte[width*height];
   for(int i=0;i<width*height;i++)luminance[i]=(byte)(img.getRGB(i%width,i/width)&255);
   var src=new PlanarYUVLuminanceSource(luminance,width,height,0,0,width,height,false);
   var url=new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(src))).getText();
   if (!url.startsWith("mangodeck://pair?v=1&pc=") || !url.contains("&fp=") || !url.contains("&c="))throw new Exception("Invalid QR data");
   System.out.println("ZXing decoded Mango QR from rendered desktop page");
 }
}
