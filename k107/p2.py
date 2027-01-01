#!/usr/bin/env python3

import subprocess
import time
from pathlib import Path

import brickpi3
from gpiozero import OutputDevice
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

FAN_GPIO = 17
FAN_ON_SECONDS = 10
FAN_OFF_SECONDS = 10

MOTOR_POWER = 40
MOTOR_STEP_SECONDS = 7
MOTOR_SEQUENCE = (-MOTOR_POWER, 0, MOTOR_POWER, 0)

screen = None
video = None
fan = None
brick = None
started_at = None
last_motor_power = None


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
    try:
        if video is not None:
            try:
                video.terminate()
                video.wait(timeout=2)
            except subprocess.TimeoutExpired:
                video.kill()
                video.wait()
            finally:
                video.stdout.close()
    finally:
        if screen is not None:
            screen.clear()


def init_fan():
    global fan

    fan = OutputDevice(FAN_GPIO, initial_value=False)


def update_fan(elapsed):
    cycle_seconds = FAN_ON_SECONDS + FAN_OFF_SECONDS
    should_run = elapsed % cycle_seconds < FAN_ON_SECONDS

    if should_run != fan.is_active:
        fan.value = should_run


def stop_fan():
    if fan is not None:
        try:
            fan.off()
        finally:
            fan.close()


def init_motor():
    global brick, last_motor_power

    brick = brickpi3.BrickPi3()
    brick.set_motor_power(brick.PORT_C, 0)
    last_motor_power = 0


def update_motor(elapsed):
    global last_motor_power

    step = int(elapsed / MOTOR_STEP_SECONDS) % len(MOTOR_SEQUENCE)
    power = MOTOR_SEQUENCE[step]

    if power != last_motor_power:
        brick.set_motor_power(brick.PORT_C, power)
        last_motor_power = power


def stop_motor():
    if brick is not None:
        brick.set_motor_power(brick.PORT_C, 0)


def main():
    elapsed = time.monotonic() - started_at
    update_fan(elapsed)
    update_motor(elapsed)
    update_screen()


def run():
    global started_at

    init_screen()
    init_fan()
    init_motor()
    started_at = time.monotonic()

    print("LYSTEX video, fan, and EV3 motor running. Press Ctrl+C to stop.", flush=True)

    while True:
        main()
        time.sleep(FRAME_DELAY)


if __name__ == "__main__":
    try:
        run()
    except KeyboardInterrupt:
        print("\nMiddle poster stopped.")
    finally:
        try:
            stop_motor()
        finally:
            try:
                stop_fan()
            finally:
                clear_screen()