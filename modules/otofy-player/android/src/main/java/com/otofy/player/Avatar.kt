package com.otofy.player

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.util.Base64
import java.io.ByteArrayOutputStream

@Suppress("DEPRECATION")
internal fun encodeAvatar(resolver: ContentResolver, uri: Uri, x: Double, y: Double, zoom: Double): String {
    val bitmap = if (Build.VERSION.SDK_INT >= 28) {
        ImageDecoder.decodeBitmap(ImageDecoder.createSource(resolver, uri)) { decoder, info, _ ->
            decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
            decoder.setTargetSampleSize((maxOf(info.size.width, info.size.height) / 1024).coerceAtLeast(1))
        }
    } else {
        val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        resolver.openInputStream(uri).use { BitmapFactory.decodeStream(it, null, options) }
        options.inJustDecodeBounds = false
        while (maxOf(options.outWidth, options.outHeight) / options.inSampleSize > 2048) options.inSampleSize *= 2
        requireNotNull(resolver.openInputStream(uri).use { BitmapFactory.decodeStream(it, null, options) })
    }
    val size = (minOf(bitmap.width, bitmap.height) / zoom.coerceIn(1.0,4.0)).toInt().coerceAtLeast(1)
    val square = Bitmap.createBitmap(bitmap, ((bitmap.width-size)*x.coerceIn(0.0,1.0)).toInt(), ((bitmap.height-size)*y.coerceIn(0.0,1.0)).toInt(), size, size)
    val avatar = Bitmap.createScaledBitmap(square, 512, 512, true)
    val output = ByteArrayOutputStream()
    for (quality in listOf(88, 75, 58, 40)) {
        output.reset()
        check(avatar.compress(Bitmap.CompressFormat.WEBP, quality, output))
        if (output.size() <= 128 * 1024) return Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
    }
    error("Avatar too large")
}
