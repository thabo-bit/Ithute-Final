package com.ithuteng.lms.service;

import com.ithuteng.lms.exception.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Handles file uploads and streaming against Supabase Storage REST API.
 */
@Service
public class SupabaseStorageService {

    private static final Set<String> MATERIAL_EXTS = Set.of("pdf", "png", "jpg", "jpeg", "webp", "gif");
    private static final Set<String> VIDEO_EXTS = Set.of("mp4", "webm", "mov", "ogv");

    private static final Map<String, String> EXT_TO_MIME = Map.ofEntries(
            Map.entry("pdf", "application/pdf"),
            Map.entry("png", "image/png"),
            Map.entry("jpg", "image/jpeg"),
            Map.entry("jpeg", "image/jpeg"),
            Map.entry("webp", "image/webp"),
            Map.entry("gif", "image/gif"),
            Map.entry("mp4", "video/mp4"),
            Map.entry("webm", "video/webm"),
            Map.entry("mov", "video/quicktime"),
            Map.entry("ogv", "video/ogg")
    );

    private final String supabaseUrl;
    private final String serviceKey;
    private final String materialsBucket;
    private final String videosBucket;
    private final boolean publicBuckets;
    private final HttpClient httpClient;

    public SupabaseStorageService(
            @Value("${app.supabase.url:}") String supabaseUrl,
            @Value("${app.supabase.service-key:}") String serviceKey,
            @Value("${app.supabase.materials-bucket:materials}") String materialsBucket,
            @Value("${app.supabase.videos-bucket:videos}") String videosBucket,
            @Value("${app.supabase.public-buckets:true}") boolean publicBuckets
    ) {
        this.supabaseUrl = supabaseUrl == null ? "" : supabaseUrl.trim().replaceAll("/+$", "");
        this.serviceKey = serviceKey == null ? "" : serviceKey.trim();
        this.materialsBucket = (materialsBucket == null || materialsBucket.isBlank()) ? "materials" : materialsBucket.trim();
        this.videosBucket = (videosBucket == null || videosBucket.isBlank()) ? "videos" : videosBucket.trim();
        this.publicBuckets = publicBuckets;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(15))
                .build();
    }

    public boolean isConfigured() {
        return !supabaseUrl.isEmpty() && !serviceKey.isEmpty();
    }

    public String getMaterialsBucket() {
        return materialsBucket;
    }

    public String getVideosBucket() {
        return videosBucket;
    }

    public record UploadResult(
            String url,
            String fileName,
            String objectPath,
            String bucket,
            String kind,
            String materialType,
            String mime,
            long size
    ) {}

    public UploadResult uploadMaterial(MultipartFile file, String folderPrefix) {
        return uploadToSupabase(file, MATERIAL_EXTS, materialsBucket, folderPrefix);
    }

    public UploadResult uploadVideo(MultipartFile file) {
        return uploadToSupabase(file, VIDEO_EXTS, videosBucket, "videos");
    }

    private UploadResult uploadToSupabase(
            MultipartFile file,
            Set<String> allowedExts,
            String bucket,
            String folderPrefix
    ) {
        if (!isConfigured()) {
            throw new ApiException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "File storage is not yet configured on the server. Please ask your administrator to connect storage."
            );
        }
        if (file == null || file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Please select a non-empty file to upload.");
        }
        long maxBytes = 150L * 1024L * 1024L;
        if (file.getSize() > maxBytes) {
            throw new ApiException(
                    HttpStatus.PAYLOAD_TOO_LARGE,
                    "File is too large. Please upload a file smaller than 150 MB."
            );
        }

        String originalName = sanitizeFilename(file.getOriginalFilename());
        String ext = extractExtension(originalName);
        if (!allowedExts.contains(ext)) {
            throw new ApiException(
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "Unsupported file type (." + ext + "). Allowed: " + String.join(", ", allowedExts)
            );
        }

        String mime = EXT_TO_MIME.getOrDefault(ext, "application/octet-stream");
        String safeFolder = (folderPrefix == null || folderPrefix.isBlank()) ? "uploads" : folderPrefix.replaceAll("[^a-zA-Z0-9_-]", "");
        String objectName = UUID.randomUUID().toString().replace("-", "") + "." + ext;
        String objectPath = safeFolder + "/" + objectName;

        java.nio.file.Path tempFile = null;
        try {
            tempFile = java.nio.file.Files.createTempFile("ithuteng-upload-", "." + ext);
            file.transferTo(tempFile);
            long fileSize = java.nio.file.Files.size(tempFile);

            ensureBucketExists(bucket);

            String uploadEndpoint = supabaseUrl + "/storage/v1/object/" + encodeSegment(bucket) + "/" + objectPath;
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(uploadEndpoint))
                    .timeout(Duration.ofSeconds(300))
                    .header("Authorization", "Bearer " + serviceKey)
                    .header("apikey", serviceKey)
                    .header("Content-Type", mime)
                    .header("x-upsert", "false")
                    .POST(HttpRequest.BodyPublishers.ofFile(tempFile))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new ApiException(
                        HttpStatus.BAD_GATEWAY,
                        "Storage could not save this file (HTTP " + response.statusCode() + "). Ensure bucket \"" + bucket + "\" accepts uploads up to 150 MB."
                );
            }

            String kind = "pdf".equals(ext) ? "pdf" : (VIDEO_EXTS.contains(ext) ? "video" : "image");
            String materialType = kind;

            String finalUrl;
            if (publicBuckets) {
                finalUrl = supabaseUrl + "/storage/v1/object/public/" + encodeSegment(bucket) + "/" + objectPath;
            } else {
                finalUrl = ("video".equals(kind) ? "/api/videos/file/" : "/api/materials/file/") + objectPath;
            }

            return new UploadResult(
                    finalUrl,
                    originalName,
                    objectPath,
                    bucket,
                    kind,
                    materialType,
                    mime,
                    fileSize
            );
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ApiException(
                    HttpStatus.BAD_GATEWAY,
                    "Upload failed while sending the file to cloud storage. Please try again."
            );
        } finally {
            if (tempFile != null) {
                try {
                    java.nio.file.Files.deleteIfExists(tempFile);
                } catch (Exception ignored) {
                    // Best-effort cleanup
                }
            }
        }
    }

    public byte[] downloadObject(String bucket, String objectPath) {
        if (!isConfigured()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Supabase Storage is not configured.");
        }
        String cleanPath = objectPath.replaceAll("^/+", "");
        if (cleanPath.contains("..")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid file path.");
        }
        try {
            String endpoint = supabaseUrl + "/storage/v1/object/" + encodeSegment(bucket) + "/" + cleanPath;
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(Duration.ofSeconds(60))
                    .header("Authorization", "Bearer " + serviceKey)
                    .header("apikey", serviceKey)
                    .GET()
                    .build();
            HttpResponse<byte[]> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofByteArray());
            if (resp.statusCode() == 404) {
                throw new ApiException(HttpStatus.NOT_FOUND, "File not found in Supabase Storage.");
            }
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                throw new ApiException(HttpStatus.BAD_GATEWAY, "Unable to fetch file from Supabase Storage.");
            }
            return resp.body();
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Error streaming file from Supabase Storage.");
        }
    }

    /**
     * Deletes an object from Supabase Storage. Returns true if deletion succeeded (or object was already absent).
     */
    public boolean deleteObject(String bucket, String objectPath) {
        if (!isConfigured() || objectPath == null || objectPath.isBlank()) {
            return false;
        }
        String targetBucket = (bucket == null || bucket.isBlank()) ? materialsBucket : bucket.trim();
        String cleanPath = objectPath.trim().replaceAll("^/+", "");
        if (cleanPath.isEmpty() || cleanPath.contains("..")) {
            return false;
        }
        try {
            String endpoint = supabaseUrl + "/storage/v1/object/" + encodeSegment(targetBucket) + "/" + cleanPath;
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(Duration.ofSeconds(20))
                    .header("Authorization", "Bearer " + serviceKey)
                    .header("apikey", serviceKey)
                    .DELETE()
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            return resp.statusCode() >= 200 && resp.statusCode() < 300;
        } catch (Exception ignored) {
            return false;
        }
    }

    /**
     * Deletes a Supabase object using explicit bucket/objectPath when available, or extracts them from the stored URL.
     */
    public boolean deleteByUrlOrPath(String url, String objectPath, String bucket) {
        if (objectPath != null && !objectPath.isBlank()) {
            return deleteObject(bucket, objectPath);
        }
        if (url == null || url.isBlank()) {
            return false;
        }
        String cleanUrl = url.trim();
        int qIdx = cleanUrl.indexOf('?');
        if (qIdx >= 0) {
            cleanUrl = cleanUrl.substring(0, qIdx);
        }
        String publicMarker = "/storage/v1/object/public/";
        int pubIdx = cleanUrl.indexOf(publicMarker);
        if (pubIdx >= 0) {
            String remainder = cleanUrl.substring(pubIdx + publicMarker.length());
            int slash = remainder.indexOf('/');
            if (slash > 0 && slash < remainder.length() - 1) {
                return deleteObject(remainder.substring(0, slash), remainder.substring(slash + 1));
            }
        }
        String matMarker = "/api/materials/file/";
        int matIdx = cleanUrl.indexOf(matMarker);
        if (matIdx >= 0) {
            return deleteObject(materialsBucket, cleanUrl.substring(matIdx + matMarker.length()));
        }
        String vidMarker = "/api/videos/file/";
        int vidIdx = cleanUrl.indexOf(vidMarker);
        if (vidIdx >= 0) {
            return deleteObject(videosBucket, cleanUrl.substring(vidIdx + vidMarker.length()));
        }
        return false;
    }

    private void ensureBucketExists(String bucket) {
        try {
            String checkUrl = supabaseUrl + "/storage/v1/bucket/" + encodeSegment(bucket);
            HttpRequest checkReq = HttpRequest.newBuilder()
                    .uri(URI.create(checkUrl))
                    .timeout(Duration.ofSeconds(10))
                    .header("Authorization", "Bearer " + serviceKey)
                    .header("apikey", serviceKey)
                    .GET()
                    .build();
            HttpResponse<String> checkRes = httpClient.send(checkReq, HttpResponse.BodyHandlers.ofString());
            if (checkRes.statusCode() >= 200 && checkRes.statusCode() < 300) {
                return;
            }
            String createPayload = "{\"id\":\"" + bucket + "\",\"name\":\"" + bucket + "\",\"public\":" + publicBuckets + "}";
            HttpRequest createReq = HttpRequest.newBuilder()
                    .uri(URI.create(supabaseUrl + "/storage/v1/bucket"))
                    .timeout(Duration.ofSeconds(10))
                    .header("Authorization", "Bearer " + serviceKey)
                    .header("apikey", serviceKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(createPayload))
                    .build();
            httpClient.send(createReq, HttpResponse.BodyHandlers.ofString());
        } catch (Exception ignored) {
            // Non-fatal: bucket may already exist with restricted metadata permissions
        }
    }

    private static String sanitizeFilename(String raw) {
        if (raw == null || raw.isBlank()) return "upload.bin";
        String base = raw.replace("\\", "/");
        int idx = base.lastIndexOf('/');
        if (idx >= 0) base = base.substring(idx + 1);
        return base.replaceAll("[^a-zA-Z0-9._-]", "_");
    }

    private static String extractExtension(String filename) {
        int dot = filename.lastIndexOf('.');
        if (dot < 0 || dot == filename.length() - 1) return "";
        return filename.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    private static String encodeSegment(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8).replace("+", "%20");
    }
}
