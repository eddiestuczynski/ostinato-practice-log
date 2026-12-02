package com.ostinato.practicelog.ui.components

import android.os.Build
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.ostinato.practicelog.data.preferences.ThemePalette

/**
 * A compact, wrapping row of Material 3 palette pills.
 *
 * Each pill previews the palette's accent colours so users can compare options
 * before committing to one. The selected pill is outlined with the current
 * primary colour and marked with a check.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ThemePaletteSelector(
    selectedPalette: ThemePalette,
    onSelectPalette: (ThemePalette) -> Unit,
    modifier: Modifier = Modifier
) {
    FlowRow(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        val dynamicColorAvailable = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S

        ThemePalette.entries.forEach { palette ->
            val selected = palette == selectedPalette
            val available = palette != ThemePalette.MATERIAL_YOU || dynamicColorAvailable
            Surface(
                shape = RoundedCornerShape(50),
                color = if (selected) {
                    MaterialTheme.colorScheme.primaryContainer
                } else {
                    MaterialTheme.colorScheme.surfaceVariant
                },
                contentColor = if (selected) {
                    MaterialTheme.colorScheme.onPrimaryContainer
                } else {
                    MaterialTheme.colorScheme.onSurfaceVariant
                },
                border = BorderStroke(
                    width = if (selected) 2.dp else 1.dp,
                    color = if (selected) {
                        MaterialTheme.colorScheme.primary
                    } else {
                        MaterialTheme.colorScheme.outline.copy(alpha = 0.55f)
                    }
                ),
                modifier = Modifier
                    .clip(RoundedCornerShape(50))
                    .alpha(if (available) 1f else 0.45f)
                    .clickable(enabled = available) { onSelectPalette(palette) }
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(7.dp)
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                        palette.previewColorArgb.forEach { argb ->
                            Box(
                                modifier = Modifier
                                    .size(11.dp)
                                    .clip(CircleShape)
                                    .background(Color(argb))
                            )
                        }
                    }
                    Text(
                        text = if (palette == ThemePalette.MATERIAL_YOU && !dynamicColorAvailable) {
                            "${palette.label} (12+)"
                        } else {
                            palette.label
                        },
                        style = MaterialTheme.typography.labelLarge
                    )
                    if (selected) {
                        Icon(
                            imageVector = Icons.Default.Check,
                            contentDescription = "Selected palette",
                            modifier = Modifier.size(15.dp)
                        )
                    }
                }
            }
        }
    }
}
