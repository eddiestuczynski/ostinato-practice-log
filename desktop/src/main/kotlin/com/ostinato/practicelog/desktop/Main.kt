package com.ostinato.practicelog.desktop

import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Window
import androidx.compose.ui.window.WindowPosition
import androidx.compose.ui.window.application
import androidx.compose.ui.window.rememberWindowState
import java.awt.Dimension

fun main() {
    application {
        val windowState = rememberWindowState(
            size = DpSize(1240.dp, 880.dp),
            position = WindowPosition(Alignment.Center)
        )

        Window(
            onCloseRequest = ::exitApplication,
            state = windowState,
            title = "Ostinato — Musician Practice Log"
        ) {
            LaunchedEffect(Unit) {
                window.minimumSize = Dimension(960, 640)
            }
            OstinatoDesktopApp()
        }
    }
}
