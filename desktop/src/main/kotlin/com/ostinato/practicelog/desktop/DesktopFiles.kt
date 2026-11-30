package com.ostinato.practicelog.desktop

import java.awt.Toolkit
import java.awt.datatransfer.StringSelection
import java.io.File
import javax.swing.JFileChooser
import javax.swing.filechooser.FileNameExtensionFilter

/** Per-user locations for the desktop database, preferences and exports. */
object AppPaths {

    val dataDir: File by lazy {
        val os = System.getProperty("os.name").lowercase()
        val home = File(System.getProperty("user.home"))
        when {
            os.contains("win") -> {
                val appData = System.getenv("APPDATA")
                if (appData.isNullOrBlank()) File(home, "AppData${File.separator}Roaming${File.separator}Ostinato")
                else File(appData, "Ostinato")
            }
            os.contains("mac") -> File(home, "Library/Application Support/Ostinato")
            else -> {
                val xdg = System.getenv("XDG_DATA_HOME")
                if (xdg.isNullOrBlank()) File(home, ".local/share/ostinato")
                else File(xdg, "ostinato")
            }
        }.apply { mkdirs() }
    }
}

/** Native file pickers and text export helpers used by the desktop shell. */
object DesktopFiles {

    fun saveTextFile(
        title: String,
        suggestedName: String,
        extensionLabel: String,
        extension: String,
        content: String
    ): File? {
        val chooser = JFileChooser().apply {
            dialogTitle = title
            fileFilter = FileNameExtensionFilter("$extensionLabel (*.$extension)", extension)
            selectedFile = File(defaultDirectory(), suggestedName)
        }
        if (chooser.showSaveDialog(null) != JFileChooser.APPROVE_OPTION) return null

        var target = chooser.selectedFile ?: return null
        if (!target.name.lowercase().endsWith(".${extension.lowercase()}")) {
            target = File(target.parentFile, "${target.name}.$extension")
        }
        return runCatching {
            target.writeText(content, Charsets.UTF_8)
            target
        }.getOrNull()
    }

    fun openTextFile(
        title: String,
        extensionLabel: String,
        vararg extensions: String
    ): Result<Pair<File, String>>? {
        val chooser = JFileChooser().apply {
            dialogTitle = title
            fileFilter = if (extensions.isEmpty()) {
                FileNameExtensionFilter("$extensionLabel (*.*)", "*")
            } else {
                FileNameExtensionFilter(
                    "$extensionLabel (${extensions.joinToString(", ") { "*.$it" }})",
                    *extensions
                )
            }
            currentDirectory = defaultDirectory()
        }
        if (chooser.showOpenDialog(null) != JFileChooser.APPROVE_OPTION) return null
        val file = chooser.selectedFile ?: return null
        return runCatching { file to file.readText(Charsets.UTF_8) }
    }

    fun copyToClipboard(text: String) {
        runCatching {
            Toolkit.getDefaultToolkit().systemClipboard.setContents(StringSelection(text), null)
        }
    }

    private fun defaultDirectory(): File {
        val documents = File(System.getProperty("user.home"), "Documents")
        return if (documents.isDirectory) documents else File(System.getProperty("user.home"))
    }
}
