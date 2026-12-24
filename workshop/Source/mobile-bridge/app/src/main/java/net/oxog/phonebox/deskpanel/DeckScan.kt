@file:Suppress("DEPRECATION")
package org.mango.controldeck

import app.mango.bridge.LocalLink
import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.hardware.Camera
import android.os.*
import android.view.*
import android.widget.*
import com.google.zxing.*
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/** Local, foreground-only scanner. Never opens a URL. MainActivity validates and asks before pairing. */
class DeckScan : Activity(), SurfaceHolder.Callback {
    private var camera: Camera? = null
    private var active = false
    private val worker = Executors.newSingleThreadExecutor()
    private val busy = AtomicBoolean()
    private lateinit var preview: SurfaceView
    private lateinit var hint: TextView
    private val tip = "Наведите камеру на QR-код Mango на ПК"

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        preview = SurfaceView(this)
        preview.holder.addCallback(this)
        hint = TextView(this).apply {
            text = tip
            textSize = 17f
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            setPadding(24,48,24,24)
        }
        setContentView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(0xff0b1719.toInt())
            fitsSystemWindows = true
            addView(hint, -1, -2)
            addView(preview, LinearLayout.LayoutParams(-1, 0, 1f))
            addView(Button(this@DeckScan).apply {
                text = "Назад"
                setOnClickListener { finish() }
            }, -1, -2)
        })
        if (state == null && Build.VERSION.SDK_INT >= 23 &&
            checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(arrayOf(Manifest.permission.CAMERA), 91)
    }

    override fun onRequestPermissionsResult(id: Int, perms: Array<out String>, grants: IntArray) {
        super.onRequestPermissionsResult(id, perms, grants)
        if (id == 91 && grants.firstOrNull() != PackageManager.PERMISSION_GRANTED) {
            Toast.makeText(this, "Можно вставить ссылку из буфера обмена", Toast.LENGTH_LONG).show()
            finish()
        } else startPreview()
    }
    override fun onResume() { super.onResume(); active = true; startPreview() }
    override fun onPause() { active = false; releaseCamera(); super.onPause() }
    override fun onDestroy() { worker.shutdownNow(); super.onDestroy() }
    override fun surfaceCreated(h: SurfaceHolder) { startPreview() }
    override fun surfaceChanged(h: SurfaceHolder, format: Int, width: Int, height: Int) {}
    override fun surfaceDestroyed(h: SurfaceHolder) { releaseCamera() }
    private fun releaseCamera() {
        val old = camera ?: return
        camera = null
        runCatching { old.setPreviewCallback(null); old.stopPreview() }
        old.release()
    }
    private fun startPreview() {
        if (!active || isFinishing || camera != null || !preview.holder.surface.isValid) return
        if (Build.VERSION.SDK_INT >= 23 && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) return
        try {
            val cam = Camera.open()
            camera = cam
            val params = cam.parameters
            val size = params.supportedPreviewSizes.minByOrNull { kotlin.math.abs(it.width - 1280) } ?: params.previewSize
            params.setPreviewSize(size.width, size.height)
            if (Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE in params.supportedFocusModes)
                params.focusMode = Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE
            cam.parameters = params
            val info = Camera.CameraInfo()
            Camera.getCameraInfo(0, info)
            cam.setDisplayOrientation((info.orientation - windowManager.defaultDisplay.rotation * 90 + 360) % 360)
            cam.setPreviewDisplay(preview.holder)
            cam.setPreviewCallback { bytes, source ->
                if (bytes != null && camera === source && busy.compareAndSet(false,true)) {
                    worker.execute {
                        val value = runCatching {
                            val y = PlanarYUVLuminanceSource(bytes,size.width,size.height,0,0,size.width,size.height,false)
                            QRCodeReader().decode(BinaryBitmap(HybridBinarizer(y))).text
                        }.getOrNull()
                        runOnUiThread {
                            if (camera === source && active && value != null) {
                                val bridge = intent.getBooleanExtra("bridge",false)
                                if (value.length <= 4096 && (if (intent.getBooleanExtra("hub",false)) LocalLink.hub(value) else if (bridge) LocalLink.accepts(value)
                                    else value.startsWith("mangodeck://pair?") && AgentLink.PairLink.parse(android.net.Uri.parse(value)) != null)) {
                                    releaseCamera()
                                    setResult(RESULT_OK, Intent().putExtra("pair", value))
                                    finish()
                                } else hint.text = if (intent.getBooleanExtra("hub",false)) "Нужен QR из раздела «Устройства»" else if (bridge) "Откройте на ПК вкладку «Экран телефона»" else "Нужен код пульта Control Deck"
                            }
                            busy.set(false)
                        }
                    }
                }
            }
            cam.startPreview()
        } catch (_: Exception) {
            releaseCamera()
            hint.text = "Камера недоступна. Скопируйте ссылку с ПК и выберите «Вставить ссылку»."
        }
    }
}
