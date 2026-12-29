package org.stemblocks.update

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.net.ConnectivityManager
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Channel
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/** A class of its own, because two libraries may not declare the same provider. */
class UpdateFiles : FileProvider()

@InvokeArg
class LoadArgs {
    lateinit var version: String
    lateinit var onPart: Channel
}

/**
 * Downloads a newer version of this app and opens the installer of Android, where the person says yes.
 * Android itself refuses a file that is not signed with the key of the installed app.
 */
@TauriPlugin
class UpdatePlugin(private val activity: Activity) : Plugin(activity) {
    private val file = File(File(activity.cacheDir, "update"), "StemBlocks.apk")

    /** Whether the network may cost money for each megabyte. */
    @Command
    fun metered(invoke: Invoke) {
        val network = activity.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        invoke.resolve(JSObject().put("metered", network.isActiveNetworkMetered))
    }

    @Command
    fun load(invoke: Invoke) {
        val args = invoke.parseArgs(LoadArgs::class.java)
        // Only a version comes from the page, so the file always comes from our own releases
        if (!Regex("""\d+\.\d+\.\d+(-beta\.\d+)?""").matches(args.version)) return invoke.reject("This is not a version")
        thread {
            try {
                if (!isNewer(args.version)) {
                    download(args)
                    if (!isNewer(args.version)) {
                        file.delete()
                        throw IllegalStateException("The file is not a newer version of this app")
                    }
                }
                invoke.resolve()
            } catch (e: Exception) {
                invoke.reject(e.message ?: "The download failed")
            }
        }
    }

    @Command
    fun install(invoke: Invoke) {
        if (!file.exists()) return invoke.reject("The file is not here any more")
        try {
            val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.update", file)
            activity.startActivity(
                Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            )
            invoke.resolve()
        } catch (e: Exception) {
            invoke.reject(e.message ?: "The installer did not open")
        }
    }

    private fun download(args: LoadArgs) {
        val url = URL("https://github.com/sulurdotdev/stemblocks/releases/download/mobile-v${args.version}/StemBlocks_${args.version}.apk")
        val part = File(file.parentFile, "part")
        file.parentFile?.mkdirs()
        file.delete()
        val link = url.openConnection() as HttpURLConnection
        link.connectTimeout = 20_000
        link.readTimeout = 30_000
        try {
            if (link.responseCode != 200) throw IllegalStateException("The server answered ${link.responseCode}")
            val whole = link.contentLength
            var done = 0L
            var said = 0
            link.inputStream.use { from ->
                part.outputStream().use { to ->
                    val some = ByteArray(1 shl 16)
                    while (true) {
                        val n = from.read(some)
                        if (n < 0) break
                        to.write(some, 0, n)
                        done += n
                        val percent = if (whole > 0) (done * 100 / whole).toInt() else 0
                        if (percent > said) {
                            said = percent
                            args.onPart.send(JSObject().put("part", percent / 100.0))
                        }
                    }
                }
            }
            if (whole > 0 && done != whole.toLong()) throw IllegalStateException("The download stopped in the middle")
            if (!part.renameTo(file)) throw IllegalStateException("There is no room for the file")
        } finally {
            link.disconnect()
            part.delete()
        }
    }

    /** The downloaded file is this app, in that version, and newer than what is installed. */
    private fun isNewer(version: String): Boolean {
        if (!file.exists()) return false
        val packages = activity.packageManager
        val it: PackageInfo = packages.getPackageArchiveInfo(file.path, 0) ?: return false
        val mine = packages.getPackageInfo(activity.packageName, 0)
        return it.packageName == activity.packageName && it.versionName == version &&
            PackageInfoCompat.getLongVersionCode(it) > PackageInfoCompat.getLongVersionCode(mine)
    }
}
