import javax.imageio.ImageIO;
import java.io.*;
import java.util.*;
import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
class QRSeries {
 public static void main(String[] args)throws Exception{
  var reader=new BufferedReader(new InputStreamReader(System.in));
  String line;int n=0,m=0;
  while((line=reader.readLine())!=null){
   var a=line.split(" ");
   var im=ImageIO.read(new ByteArrayInputStream(Base64.getDecoder().decode(a[1])));
   int w=im.getWidth();
   var src=new RGBLuminanceSource(w,w,im.getRGB(0,0,w,w,null,0,w));
   var bmp=new BinaryBitmap(new HybridBinarizer(src));
   String code;
   try{code=new QRCodeReader().decode(bmp).getText();}
   catch(ReaderException e){
    m++;
    code=new QRCodeReader().decode(bmp,Map.of(DecodeHintType.PURE_BARCODE,true)).getText();
   }
   if(!a[0].equals(code))throw new IOException("QR mismatch");
   n++;
  }
  System.out.println("QR decoded "+n+" (detector needed pure mode "+m+")");
  if(n<100)throw new IOException("Insufficient data");
 }
}
