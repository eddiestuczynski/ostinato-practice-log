package com.ostinato.practicelog.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser

/**
 * The Ostinato launcher mark: the same mahogany disc and ivory note defined by
 * `ic_launcher_background.xml` and `ic_launcher_foreground.xml`.
 *
 * Drawn in shared Compose code rather than loaded through Android resources so
 * the Android and desktop apps render an identical brand mark.
 */
@Composable
fun OstinatoBrandMark(modifier: Modifier = Modifier) {
    val notePath = remember { PathParser().parsePathString(NOTE_PATH_DATA).toPath() }

    Canvas(modifier) {
        val diameter = size.minDimension
        if (diameter <= 0f) return@Canvas

        val left = (size.width - diameter) / 2f
        val top = (size.height - diameter) / 2f
        drawCircle(
            color = BrandMahogany,
            radius = diameter / 2f,
            center = Offset(left + diameter / 2f, top + diameter / 2f)
        )

        val scale = diameter / 108f
        withTransform({
            translate(left = left, top = top)
            scale(scaleX = scale, scaleY = scale, pivot = Offset.Zero)
        }) {
            drawPath(notePath, color = BrandIvory)
        }
    }
}

private val BrandMahogany = Color(0xFF8C3B2B)
private val BrandIvory = Color(0xFFFDFBF6)

private const val NOTE_PATH_DATA =
    "M56,30v31.1c-2.2,-1.3 -4.8,-2.1 -7.5,-2.1 -7.5,0 -13.5,6 -13.5,13.5S41,86 48.5,86 62,80 62,72.5V43h14V30H56z"
