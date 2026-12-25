import javax.imageio.ImageIO;
import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
class Decode367 {
    public static void main(String[] args) throws Exception{
        var image=ImageIO.read(System.in);
        int w=image.getWidth(),h=image.getHeight();
        var source=new RGBLuminanceSource(w,h,image.getRGB(0,0,w,h,null,0,w));
        var imageCode=new BinaryBitmap(new HybridBinarizer(source));
        String code;
        try { code=new QRCodeReader().decode(imageCode).getText(); }
        catch(ReaderException e) {
            System.err.println("Using full-size symbol decoder");
            code=new QRCodeReader().decode(imageCode,java.util.Map.of(DecodeHintType.PURE_BARCODE,true)).getText();
        }
        System.out.print(code);
    }
}
