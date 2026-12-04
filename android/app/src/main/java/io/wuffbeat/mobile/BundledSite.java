package io.wuffbeat.mobile;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Collections;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class BundledSite {
    static final String HOST = "w0uff.github.io";
    static final String ROOT_PATH = "/AutoChartGenerator4K/";
    static final String HOME = "https://" + HOST + ROOT_PATH;
    static final String SIGNAL_HOST = "wuffbeat-private-rooms.felix2boulenger.workers.dev";
    private static final Pattern RANGE = Pattern.compile("^bytes=(\\d*)-(\\d*)$");
    private final AssetManager assets;
    private final Map<String, Long> sizes = new HashMap<>();

    BundledSite(AssetManager assets) throws IOException {
        this.assets = assets;
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(assets.open("bundled-files.tsv"), StandardCharsets.UTF_8))) {
            for (String line; (line = reader.readLine()) != null;) {
                int i = line.lastIndexOf('\t');
                if (i > 0) sizes.put(line.substring(0, i), Long.parseLong(line.substring(i + 1)));
            }
        }
        if (!sizes.containsKey("index.html")) throw new IOException("Missing game bundle");
    }

    static boolean sameOrigin(Uri uri, String host) {
        return "https".equals(uri.getScheme()) && host.equals(uri.getHost())
                && (uri.getPort() == -1 || uri.getPort() == 443) && uri.getUserInfo() == null;
    }

    static boolean opensGame(Uri uri) {
        return sameOrigin(uri, HOST) && (ROOT_PATH.equals(uri.getPath())
                || (ROOT_PATH + "index.html").equals(uri.getPath()));
    }

    WebResourceResponse intercept(WebResourceRequest request) {
        Uri uri = request.getUrl();
        if (sameOrigin(uri, SIGNAL_HOST)) return null;
        if (!sameOrigin(uri, HOST) || uri.getPath() == null || !uri.getPath().startsWith(ROOT_PATH)) {
            return empty(403, "Blocked");
        }
        String asset = uri.getPath().substring(ROOT_PATH.length());
        if (asset.isEmpty()) asset = "index.html";
        Long total = sizes.get(asset);
        if (total == null) return empty(404, "Not Found");
        String method = request.getMethod();
        if (!"GET".equals(method) && !"HEAD".equals(method)) return empty(405, "Method Not Allowed");

        String type = mime(asset);
        String encoding = type.startsWith("text/") || "application/json".equals(type) || "application/javascript".equals(type) ? "UTF-8" : null;
        Map<String, String> headers = new HashMap<>();
        headers.put("X-WuffBeat-Bundled", "1");
        headers.put("Accept-Ranges", "bytes");
        headers.put("Cache-Control", "no-store");
        headers.put("X-Content-Type-Options", "nosniff");
        String range = null;
        for (Map.Entry<String, String> header : request.getRequestHeaders().entrySet()) {
            if ("range".equalsIgnoreCase(header.getKey())) range = header.getValue();
        }
        long start = 0, end = total - 1;
        if (range != null) {
            long[] parsed = parseRange(range, total);
            if (parsed == null) {
                headers.put("Content-Range", "bytes */" + total);
                return new WebResourceResponse(type, encoding, 416, "Range Not Satisfiable", headers, emptyStream());
            }
            start = parsed[0]; end = parsed[1];
            headers.put("Content-Range", "bytes " + start + "-" + end + "/" + total);
        }
        long length = end - start + 1;
        headers.put("Content-Length", Long.toString(length));
        InputStream input = null;
        try {
            if ("HEAD".equals(method)) input = emptyStream();
            else {
                input = assets.open("web/" + asset, AssetManager.ACCESS_STREAMING);
                for (long skip = start; skip > 0;) {
                    long count = input.skip(skip);
                    if (count == 0) throw new IOException("Incomplete range");
                    skip -= count;
                }
                if (range != null) input = new BoundedInput(input, length);
            }
            return new WebResourceResponse(type, encoding, range == null ? 200 : 206,
                    range == null ? "OK" : "Partial Content", headers, input);
        } catch (IOException e) {
            try { if (input != null) input.close(); } catch (IOException ignored) { }
            return empty(404, "Not Found");
        }
    }

    private static long[] parseRange(String range, long total) {
        if (total <= 0) return null;
        Matcher match = RANGE.matcher(range);
        if (!match.matches()) return null;
        try {
            if (match.group(1).isEmpty()) {
                long suffix = Long.parseLong(match.group(2));
                return suffix == 0 ? null : new long[]{Math.max(0, total - suffix), total - 1};
            }
            long start = Long.parseLong(match.group(1));
            long end = match.group(2).isEmpty() ? total - 1 : Math.min(total - 1, Long.parseLong(match.group(2)));
            return start > end ? null : new long[]{start, end};
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static ByteArrayInputStream emptyStream() {
        return new ByteArrayInputStream(new byte[0]);
    }

    private static WebResourceResponse empty(int code, String label) {
        return new WebResourceResponse("text/plain", "UTF-8", code, label, Collections.emptyMap(), emptyStream());
    }

    private static String mime(String filename) {
        String ext = filename.substring(filename.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        switch (ext) {
            case "html": return "text/html";
            case "css": return "text/css";
            case "js": case "mjs": return "application/javascript";
            case "json": return "application/json";
            case "wasm": return "application/wasm";
            case "webp": return "image/webp";
            case "png": return "image/png";
            case "jpeg": case "jpg": return "image/jpeg";
            case "svg": return "image/svg+xml";
            case "woff": return "font/woff";
            case "woff2": return "font/woff2";
            case "mp3": return "audio/mpeg";
            case "wav": return "audio/wav";
            case "ogg": return "audio/ogg";
            case "m4a": return "audio/mp4";
            case "mp4": return "video/mp4";
            default: return "application/octet-stream";
        }
    }

    private static final class BoundedInput extends FilterInputStream {
        private long remaining;
        BoundedInput(InputStream input, long remaining) {
            super(input);
            this.remaining = remaining;
        }
        @Override public int read() throws IOException {
            if (remaining <= 0) return -1;
            int value = super.read();
            if (value >= 0) remaining--;
            return value;
        }
        @Override public int read(byte[] b, int off, int len) throws IOException {
            if (len == 0) return 0;
            if (remaining <= 0) return -1;
            int count = super.read(b, off, (int) Math.min(len, remaining));
            if (count > 0) remaining -= count;
            return count;
        }
        @Override public long skip(long count) throws IOException {
            long skipped = super.skip(Math.min(count, remaining));
            remaining -= skipped;
            return skipped;
        }
        @Override public int available() throws IOException {
            return (int) Math.min(super.available(), remaining);
        }
    }
}
