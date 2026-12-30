#!/usr/bin/env python3

import subprocess
import time
from pathlib import Path

from PIL import Image
from luma.core.interface.serial import spi
from luma.lcd.device import st7789


SCREEN_WIDTH = 240
SCREEN_HEIGHT = 240
SCREEN_DC = 25
SCREEN_RST = 24

VIDEO_PATH = Path(__file__).with_name("lystex.mp4")
VIDEO_FPS = 12
FRAME_DELAY = 1 / VIDEO_FPS
FRAME_BYTES = SCREEN_WIDTH * SCREEN_HEIGHT * 3

screen = None
video = None


def init_screen():
    global screen, video

    if not VIDEO_PATH.is_file():
        raise FileNotFoundError(f"Video not found: {VIDEO_PATH}")

    serial = spi(
        port=0,
        device=0,
        gpio_DC=SCREEN_DC,
        gpio_RST=SCREEN_RST,
        bus_speed_hz=16_000_000,
    )
    screen = st7789(serial, width=SCREEN_WIDTH, height=SCREEN_HEIGHT)

    video = subprocess.Popen(
        [
            "ffmpeg",
            "-nostdin",
            "-loglevel", "error",
            "-stream_loop", "-1",
            "-i", str(VIDEO_PATH),
            "-map", "0:v:0",
            "-an",
            "-vf", f"fps={VIDEO_FPS},scale={SCREEN_WIDTH}:{SCREEN_HEIGHT}",
            "-pix_fmt", "rgb24",
            "-f", "rawvideo",
            "pipe:1",
        ],
        stdout=subprocess.PIPE,
    )


def update_screen():
    frame = video.stdout.read(FRAME_BYTES)
    if len(frame) != FRAME_BYTES:
        raise RuntimeError("FFmpeg stopped sending video frames.")

    image = Image.frombytes("RGB", (SCREEN_WIDTH, SCREEN_HEIGHT), frame)
    screen.display(image)


def clear_screen():
    if video is not None:
        video.terminate()
        try:
            video.wait(timeout=2)
        except subprocess.TimeoutExpired:
            video.kill()
            video.wait()
        finally:
            video.stdout.close()

    if screen is not None:
        screen.clear()


def main():
    update_screen()


def run():
    init_screen()
    print("Both OLEDs, grid, and strip are running. Press Ctrl+C to stop.", flush=True)

    while True:
        main()
        time.sleep(FRAME_DELAY)


if __name__ == "__main__":
    try:
        run()
    except KeyboardInterrupt:
        print("\nMiddle poster stopped.")
    finally:
        clear_screen()