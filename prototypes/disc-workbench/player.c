#define _POSIX_C_SOURCE 200809L
#include <arpa/inet.h>
#include <poll.h>
#include <pthread.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <jpeglib.h>
#include <vlc/vlc.h>

enum { WIDTH = 720, HEIGHT = 480, PITCH = WIDTH * 4 };
static FILE *packets;
static pthread_mutex_t packet_lock = PTHREAD_MUTEX_INITIALIZER;
_Alignas(32) static unsigned char pixels[HEIGHT][PITCH];

static void send_packet(char kind, const void *data, uint32_t size)
{
    const uint32_t length = htonl(size);
    pthread_mutex_lock(&packet_lock);
    fputc(kind, packets);
    fwrite(&length, sizeof(length), 1, packets);
    if (size) fwrite(data, size, 1, packets);
    fflush(packets);
    pthread_mutex_unlock(&packet_lock);
}

static void *lock_video(void *context, void **planes)
{
    (void)context;
    *planes = pixels;
    return pixels;
}

static void display_video(void *context, void *picture)
{
    (void)context;
    (void)picture;
    struct jpeg_compress_struct encoder;
    struct jpeg_error_mgr error;
    unsigned char *jpeg = NULL;
    unsigned long size = 0;
    encoder.err = jpeg_std_error(&error);
    jpeg_create_compress(&encoder);
    jpeg_mem_dest(&encoder, &jpeg, &size);
    encoder.image_width = WIDTH;
    encoder.image_height = HEIGHT;
    encoder.input_components = 4;
    encoder.in_color_space = JCS_EXT_BGRX;
    jpeg_set_defaults(&encoder);
    jpeg_set_quality(&encoder, 84, TRUE);
    jpeg_start_compress(&encoder, TRUE);
    while (encoder.next_scanline < encoder.image_height) {
        JSAMPROW row = pixels[encoder.next_scanline];
        jpeg_write_scanlines(&encoder, &row, 1);
    }
    jpeg_finish_compress(&encoder);
    send_packet('V', jpeg, (uint32_t)size);
    jpeg_destroy_compress(&encoder);
    free(jpeg);
}

static void play_audio(void *context, const void *samples, unsigned count, int64_t pts)
{
    (void)context;
    (void)pts;
    send_packet('A', samples, count * 2 * sizeof(int16_t));
}

static void flush_audio(void *context, int64_t pts)
{
    (void)context;
    (void)pts;
    send_packet('F', NULL, 0);
}

static void toggle_subtitles(libvlc_media_player_t *player)
{
    if (libvlc_media_player_get_title(player) <= 0) return;
    if (libvlc_video_get_spu(player) >= 0) {
        libvlc_video_set_spu(player, -1);
        return;
    }

    libvlc_track_description_t *tracks = libvlc_video_get_spu_description(player);
    for (libvlc_track_description_t *track = tracks; track; track = track->p_next) {
        if (track->i_id >= 0) {
            libvlc_video_set_spu(player, track->i_id);
            break;
        }
    }
    if (tracks) libvlc_track_description_list_release(tracks);
}

static void remote(libvlc_media_player_t *player, const char *key)
{
    if (!strcmp(key, "up")) libvlc_media_player_navigate(player, libvlc_navigate_up);
    else if (!strcmp(key, "down")) libvlc_media_player_navigate(player, libvlc_navigate_down);
    else if (!strcmp(key, "left")) libvlc_media_player_navigate(player, libvlc_navigate_left);
    else if (!strcmp(key, "right")) libvlc_media_player_navigate(player, libvlc_navigate_right);
    else if (!strcmp(key, "enter")) libvlc_media_player_navigate(player, libvlc_navigate_activate);
    else if (!strcmp(key, "menu")) libvlc_media_player_set_title(player, 0);
    else if (!strcmp(key, "subtitles")) toggle_subtitles(player);
    else if (libvlc_media_player_get_title(player) > 0) {
        if (!strcmp(key, "previous")) libvlc_media_player_previous_chapter(player);
        else if (!strcmp(key, "next")) libvlc_media_player_next_chapter(player);
    }
}

int main(int argc, char **argv)
{
    if (argc != 2) return 2;
    packets = fdopen(dup(STDOUT_FILENO), "w");
    if (!packets || dup2(STDERR_FILENO, STDOUT_FILENO) < 0) return 2;
    setvbuf(stdin, NULL, _IONBF, 0);
    const char *options[] = {
        "--intf=dummy", "--ignore-config", "--no-video-title-show",
        "--avcodec-hw=none", "--disc-caching=150", "--aout=dummy", "--vout=vmem", "--quiet"
    };
    libvlc_instance_t *vlc = libvlc_new(sizeof(options) / sizeof(options[0]), options);
    if (!vlc) return 2;
    libvlc_media_t *media = libvlc_media_new_location(vlc, argv[1]);
    if (!media) return 2;
    libvlc_media_player_t *player = libvlc_media_player_new_from_media(media);
    libvlc_media_release(media);
    if (!player) return 2;
    libvlc_video_set_callbacks(player, lock_video, NULL, display_video, NULL);
    libvlc_video_set_format(player, "RV32", WIDTH, HEIGHT, PITCH);
    libvlc_video_set_aspect_ratio(player, "3:2");
    libvlc_audio_set_callbacks(player, play_audio, NULL, NULL, flush_audio, NULL, NULL);
    libvlc_audio_set_format(player, "S16N", 48000, 2);
    if (libvlc_media_player_play(player) < 0) return 2;

    struct pollfd input = { .fd = STDIN_FILENO, .events = POLLIN };
    char line[48];
    char previous[160] = "";
    while (1) {
        int available = poll(&input, 1, 150);
        if (available < 0) break;
        if (available > 0) {
            if (!fgets(line, sizeof(line), stdin)) break;
            line[strcspn(line, "\r\n")] = 0;
            remote(player, line);
        }
        const int title = libvlc_media_player_get_title(player);
        const int chapter = libvlc_media_player_get_chapter(player);
        const int spu = libvlc_video_get_spu(player);
        const int state = libvlc_media_player_get_state(player);
        if (state == libvlc_Error || state == libvlc_Ended) break;
        char current[160];
        int length = snprintf(current, sizeof(current),
            "{\"title\":%d,\"chapter\":%d,\"subtitles\":%s}", title, chapter,
            (title > 0 && spu >= 0) ? "true" : "false");
        if (strcmp(current, previous)) {
            send_packet('S', current, (uint32_t)length);
            strcpy(previous, current);
        }
    }

    libvlc_media_player_stop(player);
    libvlc_media_player_release(player);
    libvlc_release(vlc);
    fclose(packets);
    return 0;
}
