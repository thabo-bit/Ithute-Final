package com.ithuteng.lms.controller;

import com.ithuteng.lms.service.GeminiService;
import com.ithuteng.lms.service.SupabaseStorageService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class FileController {

    private final SupabaseStorageService supabaseStorageService;
    private final GeminiService geminiService;

    public FileController(
            SupabaseStorageService supabaseStorageService,
            GeminiService geminiService
    ) {
        this.supabaseStorageService = supabaseStorageService;
        this.geminiService = geminiService;
    }

    @GetMapping("/health")
    public ResponseEntity<Map<String, Object>> health() {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("status", "ok");
        body.put("service", "ithuteng-lms-spring-boot");
        body.put("storageConfigured", supabaseStorageService.isConfigured());
        body.put("storageProvider", "supabase");
        body.put("aiConfigured", geminiService.isConfigured());
        body.put("timestamp", Instant.now().toString());
        return ResponseEntity.ok(body);
    }

    @GetMapping("/videos/storage-status")
    public ResponseEntity<Map<String, Object>> storageStatus() {
        return ResponseEntity.ok(Map.of(
                "configured", supabaseStorageService.isConfigured(),
                "provider", "supabase",
                "videosBucket", supabaseStorageService.getVideosBucket(),
                "materialsBucket", supabaseStorageService.getMaterialsBucket()
        ));
    }

    @PostMapping("/materials/upload")
    public ResponseEntity<Map<String, Object>> uploadMaterial(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "kind", required = false) String requestedKind
    ) {
        boolean isTextbook = "textbook".equalsIgnoreCase(requestedKind);
        String folder = isTextbook ? "textbooks" : "materials";
        SupabaseStorageService.UploadResult res = supabaseStorageService.uploadMaterial(file, folder);
        String resolvedMaterialType = isTextbook && "pdf".equals(res.kind()) ? "textbook" : res.materialType();
        return ResponseEntity.ok(Map.of(
                "ok", true,
                "provider", "supabase",
                "url", res.url(),
                "fileName", res.fileName(),
                "objectPath", res.objectPath(),
                "bucket", res.bucket(),
                "kind", res.kind(),
                "materialType", resolvedMaterialType,
                "mime", res.mime(),
                "size", res.size()
        ));
    }

    @PostMapping("/videos/upload")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> uploadVideo(
            @RequestParam(value = "video", required = false) MultipartFile video,
            @RequestParam(value = "file", required = false) MultipartFile file
    ) {
        MultipartFile target = video != null ? video : file;
        SupabaseStorageService.UploadResult res = supabaseStorageService.uploadVideo(target);
        return ResponseEntity.ok(Map.of(
                "ok", true,
                "provider", "supabase",
                "url", res.url(),
                "fileName", res.fileName(),
                "objectPath", res.objectPath(),
                "bucket", res.bucket(),
                "kind", "video",
                "materialType", "video",
                "mime", res.mime(),
                "size", res.size()
        ));
    }

    @GetMapping("/materials/file/**")
    public ResponseEntity<byte[]> serveMaterial(HttpServletRequest request) {
        String path = extractSubPath(request, "/api/materials/file/");
        byte[] bytes = supabaseStorageService.downloadObject(supabaseStorageService.getMaterialsBucket(), path);
        MediaType mt = resolveMediaType(path);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + safeName(path) + "\"")
                .contentType(mt)
                .body(bytes);
    }

    @GetMapping("/videos/file/**")
    public ResponseEntity<byte[]> serveVideo(HttpServletRequest request) {
        String path = extractSubPath(request, "/api/videos/file/");
        byte[] bytes = supabaseStorageService.downloadObject(supabaseStorageService.getVideosBucket(), path);
        MediaType mt = resolveMediaType(path);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + safeName(path) + "\"")
                .contentType(mt)
                .body(bytes);
    }

    private static String extractSubPath(HttpServletRequest req, String prefix) {
        String uri = req.getRequestURI();
        int idx = uri.indexOf(prefix);
        return idx >= 0 ? uri.substring(idx + prefix.length()) : "";
    }

    private static String safeName(String path) {
        int slash = path.lastIndexOf('/');
        String name = slash >= 0 ? path.substring(slash + 1) : path;
        return name.replaceAll("[^a-zA-Z0-9._-]", "_");
    }

    private static MediaType resolveMediaType(String path) {
        String low = path.toLowerCase();
        if (low.endsWith(".pdf")) return MediaType.APPLICATION_PDF;
        if (low.endsWith(".png")) return MediaType.IMAGE_PNG;
        if (low.endsWith(".jpg") || low.endsWith(".jpeg")) return MediaType.IMAGE_JPEG;
        if (low.endsWith(".webp")) return MediaType.valueOf("image/webp");
        if (low.endsWith(".gif")) return MediaType.IMAGE_GIF;
        if (low.endsWith(".mp4")) return MediaType.valueOf("video/mp4");
        if (low.endsWith(".webm")) return MediaType.valueOf("video/webm");
        if (low.endsWith(".mov")) return MediaType.valueOf("video/quicktime");
        if (low.endsWith(".ogv")) return MediaType.valueOf("video/ogg");
        return MediaType.APPLICATION_OCTET_STREAM;
    }
}
