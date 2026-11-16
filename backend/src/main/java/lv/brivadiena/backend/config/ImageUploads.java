package lv.brivadiena.backend.config;

import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.util.UUID;

/**
 * Checks uploaded images by their content, not by the name or type the browser sends, and gives
 * them a safe file name. The original file name is never used: it could contain "../" and write
 * outside the images folder, or end in .html/.svg and be served as a page that runs scripts.
 */
public final class ImageUploads {

    /** Thrown for a file that is not a JPEG, PNG, GIF or WebP image. */
    public static class InvalidImageException extends RuntimeException {
        public InvalidImageException(String message) {
            super(message);
        }
    }

    private ImageUploads() {
    }

    /** A new random file name with the extension of the detected image type. */
    public static String newFilename(MultipartFile file) throws IOException {
        return UUID.randomUUID() + extensionOf(file);
    }

    static String extensionOf(MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new InvalidImageException("No file provided");
        }
        byte[] head = new byte[12];
        int read;
        try (InputStream in = file.getInputStream()) {
            read = in.readNBytes(head, 0, head.length);
        }
        if (read >= 3 && (head[0] & 0xFF) == 0xFF && (head[1] & 0xFF) == 0xD8 && (head[2] & 0xFF) == 0xFF) {
            return ".jpg";
        }
        if (read >= 8 && (head[0] & 0xFF) == 0x89 && head[1] == 'P' && head[2] == 'N' && head[3] == 'G'
                && head[4] == 0x0D && head[5] == 0x0A && head[6] == 0x1A && head[7] == 0x0A) {
            return ".png";
        }
        if (read >= 6 && head[0] == 'G' && head[1] == 'I' && head[2] == 'F' && head[3] == '8'
                && (head[4] == '7' || head[4] == '9') && head[5] == 'a') {
            return ".gif";
        }
        if (read >= 12 && head[0] == 'R' && head[1] == 'I' && head[2] == 'F' && head[3] == 'F'
                && head[8] == 'W' && head[9] == 'E' && head[10] == 'B' && head[11] == 'P') {
            return ".webp";
        }
        throw new InvalidImageException("Only JPEG, PNG, GIF and WebP images are allowed");
    }
}
