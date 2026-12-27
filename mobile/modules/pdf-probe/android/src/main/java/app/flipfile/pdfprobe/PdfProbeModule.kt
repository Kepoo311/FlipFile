package app.flipfile.pdfprobe

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import java.io.File

class PdfProbeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PdfProbe")

    AsyncFunction("renderPdfFiles") { uri: String, requests: List<Map<String, Any?>>, targetWidth: Int, format: String, outDir: String ->
      val started = System.currentTimeMillis()
      val path = uri.removePrefix("file://")
      val result = LinkedHashMap<String, Any?>()
      var descriptor: ParcelFileDescriptor? = null
      var renderer: PdfRenderer? = null
      try {
        descriptor = ParcelFileDescriptor.open(File(path), ParcelFileDescriptor.MODE_READ_ONLY)
        renderer = PdfRenderer(descriptor)
        val dir = File(outDir.removePrefix("file://"))
        dir.mkdirs()
        val pages = ArrayList<Map<String, Any?>>()
        for (request in requests) {
          val pageNumber = (request["page"] as? Number)?.toInt() ?: continue
          val rotation = (request["rotation"] as? Number)?.toInt() ?: 0
          val width = (request["width"] as? Number)?.toInt() ?: targetWidth
          val scale = (request["scale"] as? Number)?.toFloat()
          val index = pageNumber - 1
          if (index < 0 || index >= renderer.pageCount) {
            throw IllegalArgumentException("PAGE_OUT_OF_RANGE $pageNumber/${renderer.pageCount}")
          }
          pages.add(renderPageFile(renderer, index, rotation, width, scale, format, dir, requestName(request)))
        }
        result["ok"] = true
        result["pageCount"] = renderer.pageCount
        result["pages"] = pages
        result["totalMs"] = System.currentTimeMillis() - started
      } catch (error: Throwable) {
        result["ok"] = false
        result["error"] = mapError(error)
        result["totalMs"] = System.currentTimeMillis() - started
      } finally {
        try {
          renderer?.close()
        } catch (_: Throwable) {
        }
        try {
          descriptor?.close()
        } catch (_: Throwable) {
        }
      }
      result
    }

    AsyncFunction("renderPdf") { uri: String, requests: List<Map<String, Any?>>, targetWidth: Int ->
      val started = System.currentTimeMillis()
      val path = uri.removePrefix("file://")
      val result = LinkedHashMap<String, Any?>()
      var descriptor: ParcelFileDescriptor? = null
      var renderer: PdfRenderer? = null
      try {
        descriptor = ParcelFileDescriptor.open(File(path), ParcelFileDescriptor.MODE_READ_ONLY)
        renderer = PdfRenderer(descriptor)
        val pages = ArrayList<Map<String, Any?>>()
        for (request in requests) {
          val pageNumber = (request["page"] as? Number)?.toInt() ?: continue
          val rotation = (request["rotation"] as? Number)?.toInt() ?: 0
          val width = (request["width"] as? Number)?.toInt() ?: targetWidth
          val index = pageNumber - 1
          if (index < 0 || index >= renderer.pageCount) {
            throw IllegalArgumentException("PAGE_OUT_OF_RANGE $pageNumber/${renderer.pageCount}")
          }
          pages.add(renderPage(renderer, index, rotation, width))
        }
        result["ok"] = true
        result["pageCount"] = renderer.pageCount
        result["pages"] = pages
        result["totalMs"] = System.currentTimeMillis() - started
      } catch (error: Throwable) {
        result["ok"] = false
        result["error"] = "${error.javaClass.simpleName}: ${error.message}"
        result["totalMs"] = System.currentTimeMillis() - started
      } finally {
        try {
          renderer?.close()
        } catch (_: Throwable) {
        }
        try {
          descriptor?.close()
        } catch (_: Throwable) {
        }
      }
      result
    }

    AsyncFunction("flattenImage") { uri: String, background: String, quality: Int, outPath: String ->
      val result = LinkedHashMap<String, Any?>()
      try {
        val path = uri.removePrefix("file://")
        val decoded = BitmapFactory.decodeFile(path) ?: throw IllegalStateException("DECODE_FAILED")
        val flat = Bitmap.createBitmap(decoded.width, decoded.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(flat)
        canvas.drawColor(Color.parseColor(background))
        canvas.drawBitmap(decoded, 0f, 0f, null)
        val file = File(outPath.removePrefix("file://"))
        file.parentFile?.mkdirs()
        val stream = java.io.FileOutputStream(file)
        try {
          flat.compress(Bitmap.CompressFormat.JPEG, quality.coerceIn(1, 100), stream)
        } finally {
          stream.close()
        }
        result["ok"] = true
        result["path"] = file.absolutePath
        result["width"] = flat.width
        result["height"] = flat.height
        result["bytes"] = file.length()
        decoded.recycle()
        flat.recycle()
      } catch (error: Throwable) {
        result["ok"] = false
        result["error"] = mapError(error)
      }
      result
    }

    AsyncFunction("alphaComposite") { pngBase64: String, background: String ->
      val started = System.currentTimeMillis()
      val result = LinkedHashMap<String, Any?>()
      try {
        val bytes = Base64.decode(pngBase64, Base64.DEFAULT)
        val source = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
          ?: throw IllegalStateException("DECODE_FAILED")
        val composited = Bitmap.createBitmap(source.width, source.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(composited)
        canvas.drawColor(Color.parseColor(background))
        canvas.drawBitmap(source, 0f, 0f, null)
        val samples = ArrayList<Int>()
        for (y in 0 until composited.height) {
          for (x in 0 until composited.width) {
            samples.add(composited.getPixel(x, y))
          }
        }
        val output = ByteArrayOutputStream()
        composited.compress(Bitmap.CompressFormat.JPEG, 92, output)
        val jpegBytes = output.toByteArray()
        val back = BitmapFactory.decodeByteArray(jpegBytes, 0, jpegBytes.size)
          ?: throw IllegalStateException("JPEG_DECODE_FAILED")
        val jpegSamples = ArrayList<Int>()
        for (y in 0 until back.height) {
          for (x in 0 until back.width) {
            jpegSamples.add(back.getPixel(x, y))
          }
        }
        result["ok"] = true
        result["width"] = composited.width
        result["height"] = composited.height
        result["composited"] = samples
        result["jpegPixels"] = jpegSamples
        result["jpegBytes"] = jpegBytes.size
        result["totalMs"] = System.currentTimeMillis() - started
        source.recycle()
        composited.recycle()
        back.recycle()
      } catch (error: Throwable) {
        result["ok"] = false
        result["error"] = "${error.javaClass.simpleName}: ${error.message}"
        result["totalMs"] = System.currentTimeMillis() - started
      }
      result
    }
  }

  private fun mapError(error: Throwable): String {
    val name = error.javaClass.simpleName
    val message = error.message ?: ""
    if (error is SecurityException || message.contains("password", ignoreCase = true)) {
      return "PDF_LOCKED"
    }
    if (error is IllegalArgumentException && message.startsWith("PAGE_OUT_OF_RANGE")) {
      return "BAD_RANGE"
    }
    if (error is java.io.IOException) {
      return "CORRUPT"
    }
    return "$name: $message"
  }

  private fun renderBitmap(renderer: PdfRenderer, index: Int, rotation: Int, targetWidth: Int, scaleOverride: Float?): Bitmap {
    val page = renderer.openPage(index)
    try {
      // `scaleOverride` = piksel per poin PDF (sama dengan semantik desktop:
      // 1× = 1 px/poin, 2× = 144 dpi, 3× = 216 dpi). Tanpa itu, pakai lebar target.
      val scale = scaleOverride ?: (targetWidth.toFloat() / page.width.coerceAtLeast(1))
      val normalized = ((rotation % 360) + 360) % 360
      val widthPx = Math.round(page.width * scale)
      val heightPx = Math.round(page.height * scale)
      val landscape = normalized == 90 || normalized == 270
      val bitmapWidth = if (landscape) heightPx else widthPx
      val bitmapHeight = if (landscape) widthPx else heightPx
      val bitmap = Bitmap.createBitmap(bitmapWidth.coerceAtLeast(1), bitmapHeight.coerceAtLeast(1), Bitmap.Config.ARGB_8888)
      val canvas = Canvas(bitmap)
      canvas.drawColor(Color.WHITE)
      val matrix = Matrix()
      matrix.postScale(scale, scale)
      when (normalized) {
        90 -> {
          matrix.postRotate(90f)
          matrix.postTranslate(heightPx.toFloat(), 0f)
        }
        180 -> {
          matrix.postRotate(180f)
          matrix.postTranslate(widthPx.toFloat(), heightPx.toFloat())
        }
        270 -> {
          matrix.postRotate(270f)
          matrix.postTranslate(0f, widthPx.toFloat())
        }
      }
      page.render(bitmap, null, matrix, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
      return bitmap
    } finally {
      page.close()
    }
  }

  private fun requestName(request: Map<String, Any?>): String? {
    val raw = (request["name"] as? String)?.trim() ?: return null
    if (raw.isEmpty() || !Regex("^[A-Za-z0-9_-]{1,64}$").matches(raw)) return null
    return raw
  }

  private fun renderPageFile(
    renderer: PdfRenderer,
    index: Int,
    rotation: Int,
    targetWidth: Int,
    scaleOverride: Float?,
    format: String,
    outDir: File,
    fileName: String? = null,
  ): Map<String, Any?> {
    val started = System.currentTimeMillis()
    val normalized = ((rotation % 360) + 360) % 360
    val bitmap = renderBitmap(renderer, index, rotation, targetWidth, scaleOverride)
    try {
      val ext = if (format == "png") "png" else "jpeg"
      val compressFormat = if (format == "png") Bitmap.CompressFormat.PNG else Bitmap.CompressFormat.JPEG
      val file = File(outDir, if (fileName != null) "$fileName.$ext" else "halaman_${index + 1}.$ext")
      val stream = java.io.FileOutputStream(file)
      try {
        stream.use { bitmap.compress(compressFormat, 85, it) }
      } catch (_: Throwable) {
      }
      val result = LinkedHashMap<String, Any?>()
      result["page"] = index + 1
      result["rotation"] = normalized
      result["targetWidth"] = targetWidth
      result["width"] = bitmap.width
      result["height"] = bitmap.height
      result["ms"] = System.currentTimeMillis() - started
      result["bytes"] = file.length()
      result["path"] = file.absolutePath
      return result
    } finally {
      bitmap.recycle()
    }
  }

  private fun renderPage(renderer: PdfRenderer, index: Int, rotation: Int, targetWidth: Int): Map<String, Any?> {
    val started = System.currentTimeMillis()
    val normalized = ((rotation % 360) + 360) % 360
    val bitmap = renderBitmap(renderer, index, rotation, targetWidth, null)
    val output = ByteArrayOutputStream()
    bitmap.compress(Bitmap.CompressFormat.JPEG, 82, output)
    val jpegBytes = output.toByteArray()
    val result = LinkedHashMap<String, Any?>()
    result["page"] = index + 1
    result["rotation"] = normalized
    result["targetWidth"] = targetWidth
    result["width"] = bitmap.width
    result["height"] = bitmap.height
    result["ms"] = System.currentTimeMillis() - started
    result["bytes"] = jpegBytes.size
    bitmap.recycle()
    return result
  }
}
