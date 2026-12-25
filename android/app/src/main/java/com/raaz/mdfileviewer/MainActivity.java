package com.raaz.mdfileviewer;

import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import androidx.activity.EdgeToEdge;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private static final int MAX_OPEN_BYTES = 10 * 1024 * 1024;
    private static final String PREFS_NAME = "mdviewer_android_prefs";
    private static final String KEY_FOLDER_URI = "saved_folder_tree_uri";
    private static final Uri DEFAULT_DOCUMENTS_TREE_URI = Uri.parse(
        "content://com.android.externalstorage.documents/document/primary%3ADocuments"
    );

    private static final Set<String> SUPPORTED_EXTENSIONS = new HashSet<>(Arrays.asList(
        ".md", ".markdown", ".txt", ".log", ".mmd", ".mermaid",
        ".json", ".csv", ".tsv", ".yaml", ".yml", ".xml",
        ".html", ".htm", ".css", ".js", ".mjs", ".cjs", ".ts",
        ".py", ".sql", ".sh", ".ps1", ".bat", ".java", ".kt",
        ".c", ".cpp", ".go", ".rs", ".ini", ".conf", ".pdf"
    ));

    private String pendingFileJson = null;
    private ActivityResultLauncher<Uri> folderPickerLauncher;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        folderPickerLauncher = registerForActivityResult(
            new ActivityResultContracts.OpenDocumentTree(),
            treeUri -> {
                if (treeUri == null) return;
                try {
                    int flags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
                    getContentResolver().takePersistableUriPermission(treeUri, flags);
                } catch (Exception e) {
                    try {
                        getContentResolver().takePersistableUriPermission(treeUri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    } catch (Exception ignored) {}
                }
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                    .edit()
                    .putString(KEY_FOLDER_URI, treeUri.toString())
                    .apply();
                loadFolderUriAsync(treeUri);
            }
        );

        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new AndroidFileBridge(), "AndroidFileBridge");
        }
        handleIncomingIntent(getIntent(), false);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingIntent(intent, true);
    }

    private boolean isSupportedFile(String name) {
        if (name == null) return false;
        String lower = name.toLowerCase();
        int dot = lower.lastIndexOf('.');
        return dot >= 0 && SUPPORTED_EXTENSIONS.contains(lower.substring(dot));
    }

    private byte[] readStreamBytes(InputStream is) throws Exception {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        int total = 0;
        int read;
        while ((read = is.read(chunk)) != -1) {
            total += read;
            if (total > MAX_OPEN_BYTES) break;
            buffer.write(chunk, 0, read);
        }
        return buffer.toByteArray();
    }

    private JSONObject buildFilePayload(String name, String mime, byte[] bytes) throws Exception {
        boolean isPdf = "application/pdf".equalsIgnoreCase(mime) || name.toLowerCase().endsWith(".pdf");
        String content = isPdf
            ? Base64.encodeToString(bytes, Base64.NO_WRAP)
            : new String(bytes, StandardCharsets.UTF_8);
        JSONObject item = new JSONObject();
        item.put("name", name);
        item.put("content", content);
        item.put("isBase64", isPdf);
        return item;
    }

    private void dispatchWebEvent(String eventName, String json) {
        if (getBridge() != null && getBridge().getWebView() != null) {
            String js = "window.dispatchEvent(new CustomEvent('" + eventName + "', { detail: " + json + " }));";
            getBridge().getWebView().post(() -> getBridge().getWebView().evaluateJavascript(js, null));
        }
    }

    private void loadFolderUriAsync(Uri treeUri) {
        new Thread(() -> {
            try {
                String treeDocId = DocumentsContract.getTreeDocumentId(treeUri);
                Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, treeDocId);
                JSONArray filesArray = new JSONArray();

                String[] projection = new String[] {
                    DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                    DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                    DocumentsContract.Document.COLUMN_MIME_TYPE
                };

                try (Cursor cursor = getContentResolver().query(childrenUri, projection, null, null, null)) {
                    if (cursor != null) {
                        int idIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DOCUMENT_ID);
                        int nameIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DISPLAY_NAME);
                        int mimeIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_MIME_TYPE);

                        while (cursor.moveToNext()) {
                            String docId = idIdx >= 0 ? cursor.getString(idIdx) : null;
                            String name = nameIdx >= 0 ? cursor.getString(nameIdx) : null;
                            String mime = mimeIdx >= 0 ? cursor.getString(mimeIdx) : null;
                            if (docId == null || name == null) continue;
                            if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) continue;
                            if (!isSupportedFile(name)) continue;

                            Uri fileUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
                            try (InputStream is = getContentResolver().openInputStream(fileUri)) {
                                if (is == null) continue;
                                filesArray.put(buildFilePayload(name, mime, readStreamBytes(is)));
                            } catch (Exception ignored) {}
                        }
                    }
                }

                String folderLabel = treeDocId != null && treeDocId.contains(":")
                    ? treeDocId.substring(treeDocId.indexOf(':') + 1)
                    : "Folder";
                if (folderLabel.isEmpty()) folderLabel = "Documents";

                JSONObject payload = new JSONObject();
                payload.put("folderName", folderLabel);
                payload.put("files", filesArray);
                dispatchWebEvent("mdviewer:open-external-folder", payload.toString());
            } catch (Exception ignored) {}
        }).start();
    }

    private void collectFolderMetadataRecursive(
        Uri treeUri,
        String docId,
        String folderPath,
        int depth,
        JSONArray itemsArray
    ) {
        if (depth > 6 || itemsArray.length() >= 1500) return;
        Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, docId);
        String[] projection = new String[] {
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE,
            DocumentsContract.Document.COLUMN_SIZE,
            DocumentsContract.Document.COLUMN_LAST_MODIFIED
        };

        try (Cursor cursor = getContentResolver().query(childrenUri, projection, null, null, null)) {
            if (cursor == null) return;
            int idIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DOCUMENT_ID);
            int nameIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DISPLAY_NAME);
            int mimeIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_MIME_TYPE);
            int sizeIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_SIZE);
            int modIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_LAST_MODIFIED);

            while (cursor.moveToNext()) {
                if (itemsArray.length() >= 1500) break;
                String childId = idIdx >= 0 ? cursor.getString(idIdx) : null;
                String name = nameIdx >= 0 ? cursor.getString(nameIdx) : null;
                String mime = mimeIdx >= 0 ? cursor.getString(mimeIdx) : null;
                long size = sizeIdx >= 0 ? cursor.getLong(sizeIdx) : 0L;
                long lastModified = modIdx >= 0 ? cursor.getLong(modIdx) : 0L;
                if (childId == null || name == null) continue;

                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) {
                    if (name.startsWith(".") || "node_modules".equals(name)) continue;
                    String subPath = folderPath.isEmpty() ? name : (folderPath + "/" + name);
                    collectFolderMetadataRecursive(treeUri, childId, subPath, depth + 1, itemsArray);
                    continue;
                }
                if (!isSupportedFile(name)) continue;

                Uri fileUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, childId);
                try {
                    JSONObject item = new JSONObject();
                    item.put("name", name);
                    item.put("folder", folderPath);
                    item.put("uri", fileUri.toString());
                    item.put("mime", mime != null ? mime : "");
                    item.put("size", size);
                    item.put("lastModified", lastModified);
                    itemsArray.put(item);
                } catch (Exception ignored) {}
            }
        } catch (Exception ignored) {}
    }

    private void loadFolderMetadataAsync(Uri treeUri) {
        new Thread(() -> {
            try {
                String treeDocId = DocumentsContract.getTreeDocumentId(treeUri);
                String folderLabel = treeDocId != null && treeDocId.contains(":")
                    ? treeDocId.substring(treeDocId.indexOf(':') + 1)
                    : "Folder";
                if (folderLabel.isEmpty()) folderLabel = "Documents";

                JSONArray itemsArray = new JSONArray();
                collectFolderMetadataRecursive(treeUri, treeDocId, folderLabel, 0, itemsArray);

                JSONObject payload = new JSONObject();
                payload.put("folderName", folderLabel);
                payload.put("items", itemsArray);
                dispatchWebEvent("mdviewer:gallery-metadata", payload.toString());
            } catch (Exception ignored) {}
        }).start();
    }

    private void handleIncomingIntent(Intent intent, boolean dispatchImmediately) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) {
            return;
        }
        Uri uri = intent.getData();
        if (uri == null) {
            return;
        }

        try (InputStream is = getContentResolver().openInputStream(uri)) {
            if (is == null) return;
            String name = resolveDisplayName(uri);
            String mime = getContentResolver().getType(uri);
            String json = buildFilePayload(name, mime, readStreamBytes(is)).toString();

            if (dispatchImmediately) {
                dispatchWebEvent("mdviewer:open-external-file", json);
            } else {
                pendingFileJson = json;
            }
        } catch (Exception ignored) {
            // Ignore unreadable URIs safely.
        }
    }

    private String resolveDisplayName(Uri uri) {
        String result = null;
        if ("content".equals(uri.getScheme())) {
            try (Cursor cursor = getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) {
                    int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (idx >= 0) result = cursor.getString(idx);
                }
            } catch (Exception ignored) {}
        }
        if (result == null || result.trim().isEmpty()) {
            result = uri.getLastPathSegment();
        }
        if (result == null || result.trim().isEmpty()) {
            return "document.md";
        }
        int slash = result.lastIndexOf('/');
        return slash >= 0 ? result.substring(slash + 1) : result;
    }

    private class AndroidFileBridge {
        @JavascriptInterface
        public String consumePendingFile() {
            String json = pendingFileJson;
            pendingFileJson = null;
            return json;
        }

        @JavascriptInterface
        public boolean openFolderPicker() {
            if (folderPickerLauncher == null) return false;
            runOnUiThread(() -> folderPickerLauncher.launch(DEFAULT_DOCUMENTS_TREE_URI));
            return true;
        }

        @JavascriptInterface
        public boolean hasSavedFolder() {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            String uriStr = prefs.getString(KEY_FOLDER_URI, null);
            return uriStr != null && !uriStr.isEmpty();
        }

        @JavascriptInterface
        public boolean refreshSavedFolder() {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            String uriStr = prefs.getString(KEY_FOLDER_URI, null);
            if (uriStr == null || uriStr.isEmpty()) return false;
            loadFolderUriAsync(Uri.parse(uriStr));
            return true;
        }

        @JavascriptInterface
        public boolean listSavedFolderMetadata() {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            String uriStr = prefs.getString(KEY_FOLDER_URI, null);
            if (uriStr == null || uriStr.isEmpty()) return false;
            loadFolderMetadataAsync(Uri.parse(uriStr));
            return true;
        }

        @JavascriptInterface
        public boolean openDocumentUri(String uriString) {
            if (uriString == null || uriString.isEmpty()) return false;
            new Thread(() -> {
                try {
                    Uri uri = Uri.parse(uriString);
                    try (InputStream is = getContentResolver().openInputStream(uri)) {
                        if (is == null) return;
                        String name = resolveDisplayName(uri);
                        String mime = getContentResolver().getType(uri);
                        String json = buildFilePayload(name, mime, readStreamBytes(is)).toString();
                        dispatchWebEvent("mdviewer:open-external-file", json);
                    }
                } catch (Exception ignored) {}
            }).start();
            return true;
        }
    }
}
