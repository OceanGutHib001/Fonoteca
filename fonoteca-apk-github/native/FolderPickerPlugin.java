package com.fonoteca.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayDeque;
import java.util.Locale;

@CapacitorPlugin(name = "FolderPicker")
public class FolderPickerPlugin extends Plugin {

    private static final String[] AUDIO_EXT = {
        "mp3", "flac", "wav", "ogg", "m4a", "aac", "opus", "webm", "aiff", "aif", "wma"
    };

    private static boolean isAudio(String name, String mime) {
        if (mime != null && mime.startsWith("audio/")) return true;
        int dot = name.lastIndexOf('.');
        if (dot < 0) return false;
        String ext = name.substring(dot + 1).toLowerCase(Locale.ROOT);
        for (String e : AUDIO_EXT) {
            if (e.equals(ext)) return true;
        }
        return false;
    }

    @PluginMethod
    public void pickFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        startActivityForResult(call, intent, "onFolderPicked");
    }

    @ActivityCallback
    private void onFolderPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (
            result.getResultCode() != Activity.RESULT_OK ||
            result.getData() == null ||
            result.getData().getData() == null
        ) {
            call.reject("cancelled");
            return;
        }
        final Uri treeUri = result.getData().getData();
        new Thread(() -> {
            try {
                call.resolve(scanTree(treeUri));
            } catch (Exception e) {
                call.reject("scan_failed: " + e.getMessage());
            }
        }).start();
    }

    private JSObject scanTree(Uri treeUri) throws Exception {
        ContentResolver cr = getContext().getContentResolver();
        String rootDocId = DocumentsContract.getTreeDocumentId(treeUri);
        String rootName = rootDocId;
        int colon = rootName.lastIndexOf(':');
        if (colon >= 0) rootName = rootName.substring(colon + 1);
        int slash = rootName.lastIndexOf('/');
        if (slash >= 0) rootName = rootName.substring(slash + 1);
        if (rootName.isEmpty()) rootName = "Musica";

        JSArray files = new JSArray();
        ArrayDeque<String[]> queue = new ArrayDeque<>();
        queue.add(new String[] { rootDocId, "" });

        String[] projection = new String[] {
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE,
            DocumentsContract.Document.COLUMN_LAST_MODIFIED,
            DocumentsContract.Document.COLUMN_SIZE
        };

        while (!queue.isEmpty()) {
            String[] cur = queue.poll();
            Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, cur[0]);
            Cursor c = null;
            try {
                c = cr.query(childrenUri, projection, null, null, null);
                if (c == null) continue;
                while (c.moveToNext()) {
                    String id = c.getString(0);
                    String name = c.getString(1);
                    String mime = c.getString(2);
                    long modified = c.isNull(3) ? 0L : c.getLong(3);
                    long size = c.isNull(4) ? 0L : c.getLong(4);
                    if (id == null || name == null) continue;
                    String rel = cur[1].isEmpty() ? name : cur[1] + "/" + name;
                    if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) {
                        queue.add(new String[] { id, rel });
                    } else if (isAudio(name, mime)) {
                        JSObject f = new JSObject();
                        f.put("uri", DocumentsContract.buildDocumentUriUsingTree(treeUri, id).toString());
                        f.put("name", name);
                        f.put("relativePath", rootName + "/" + rel);
                        f.put("size", size);
                        f.put("lastModified", modified);
                        files.put(f);
                    }
                }
            } finally {
                if (c != null) c.close();
            }
        }

        JSObject out = new JSObject();
        out.put("rootName", rootName);
        out.put("files", files);
        return out;
    }

    @PluginMethod
    public void copyToCache(PluginCall call) {
        final String uriStr = call.getString("uri");
        final String name = call.getString("name", "audio");
        if (uriStr == null) {
            call.reject("uri requerido");
            return;
        }
        new Thread(() -> {
            try {
                File dir = new File(getContext().getCacheDir(), "imports");
                dir.mkdirs();
                String safe = name.replaceAll("[^A-Za-z0-9._-]", "_");
                File out = new File(dir, System.nanoTime() + "_" + safe);
                try (
                    InputStream in = getContext().getContentResolver().openInputStream(Uri.parse(uriStr));
                    OutputStream os = new FileOutputStream(out)
                ) {
                    if (in == null) throw new Exception("no se pudo abrir el archivo");
                    byte[] buf = new byte[256 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        os.write(buf, 0, n);
                    }
                }
                JSObject r = new JSObject();
                r.put("path", out.getAbsolutePath());
                call.resolve(r);
            } catch (Exception e) {
                call.reject("copy_failed: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void removeCached(PluginCall call) {
        String path = call.getString("path");
        if (path != null) {
            try {
                File f = new File(path);
                File dir = new File(getContext().getCacheDir(), "imports");
                if (f.getCanonicalPath().startsWith(dir.getCanonicalPath() + File.separator)) {
                    f.delete();
                }
            } catch (Exception ignored) {
                // no pasa nada si no se puede borrar
            }
        }
        call.resolve();
    }
}
