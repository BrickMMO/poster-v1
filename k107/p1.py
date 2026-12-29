#!/usr/bin/env python3

import math
import time

from luma.core.interface.serial import i2c
from luma.core.render import canvas
from luma.oled.device import sh1106, ssd1306
from PIL import ImageFont
from rpi_ws281x import Color
from rpi_ws281x.rpi_ws281x import ws
from smbus2 import SMBus

TCA_ADDRESS = 0x70
OLED_ADDRESS = 0x3C
WIDE_OLED_CHANNEL = 0
SQUARE_OLED_CHANNEL = 2

GRID_WIDTH = 32
GRID_HEIGHT = 8
GRID_COUNT = GRID_WIDTH * GRID_HEIGHT
GRID_LIT_COUNT = GRID_COUNT
GRID_PIN = 18
GRID_CHANNEL = 0
GRID_BRIGHTNESS = 50
GRID_SERPENTINE = True
GRID_WAVE_COLORS = (
    Color(0, 0, 255),    # Blue
    Color(0, 255, 0),    # Green
    Color(255, 0, 255),  # Purple
)

STRIP_COUNT = 23
STRIP_PIN = 19
STRIP_CHANNEL = 1
STRIP_BRIGHTNESS = 50

LED_DMA = 10
LED_BRIGHTNESS = 24
LED_BLUE = Color(0, 0, 255)
FRAME_DELAY = 0.5

wide_oled = None
square_oled = None
led_controller = None
led_controller_started = False
led_grid = None
led_strip = None

# Five rows by three columns, drawn at double width and triple height.
DIGITS = {
    "0": (7, 5, 5, 5, 7),
    "1": (2, 6, 2, 2, 7),
    "2": (7, 1, 7, 4, 7),
    "3": (7, 1, 7, 1, 7),
    "4": (5, 5, 7, 1, 1),
    "5": (7, 4, 7, 1, 7),
    "6": (7, 4, 7, 5, 7),
    "7": (7, 1, 2, 4, 4),
    "8": (7, 5, 7, 5, 7),
    "9": (7, 5, 7, 1, 7),
    "%": (4, 1, 2, 4, 1),
}


def init_wide_oled():
    global wide_oled

    bus.write_byte(TCA_ADDRESS, 1 << WIDE_OLED_CHANNEL)
    wide_oled = sh1106(
        i2c(port=1, address=OLED_ADDRESS),
        width=128,
        height=32,
    )


def update_wide_oled():
    bus.write_byte(TCA_ADDRESS, 1 << WIDE_OLED_CHANNEL)

    # Cycle from 60% to 80% and back at one point per half-second.
    elapsed = time.monotonic() - started_at
    step = int(elapsed / 0.5) % 40
    percent = 60 + min(step, 40 - step)

    with canvas(wide_oled) as draw:
        draw.rectangle((0, 0, 89, 31), outline="white")
        draw.rectangle((90, 10, 95, 21), fill="white")

        fill_width = round(84 * percent / 100)
        draw.rectangle((3, 3, 3 + fill_width - 1, 28), fill="white")

        for index, character in enumerate(f"{percent}%"):
            for row, pattern in enumerate(DIGITS[character]):
                for column in range(3):
                    if pattern & (4 >> column):
                        x = 100 + index * 9 + column * 2
                        y = 8 + row * 3
                        draw.rectangle((x, y, x + 1, y + 2), fill="white")


def init_square_oled():
    global square_oled

    bus.write_byte(TCA_ADDRESS, 1 << SQUARE_OLED_CHANNEL)
    square_oled = ssd1306(
        i2c(port=1, address=OLED_ADDRESS),
        width=128,
        height=64,
    )


def update_square_oled():
    bus.write_byte(TCA_ADDRESS, 1 << SQUARE_OLED_CHANNEL)

    try:
        font = ImageFont.truetype(
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 10
        )
    except OSError:
        font = ImageFont.load_default()

    # Each simulated reading has its own range and timing.
    elapsed = time.monotonic() - started_at
    battery = round(75 + 9 * math.sin(math.tau * elapsed / 23))
    temperature = round(35 + 3 * math.sin(math.tau * elapsed / 31))
    load = round(45 + 15 * math.sin(math.tau * elapsed / 13))

    dials = (
        (21, "BATT", battery, 100, f"{battery}%"),
        (64, "TEMP", temperature, 60, f"{temperature}C"),
        (106, "LOAD", load, 100, f"{load}%"),
    )

    def centered_text(draw, text, center_x, y):
        left, top, right, _ = draw.textbbox((0, 0), text, font=font)
        x = center_x - (right - left) // 2 - left
        draw.text((x, y - top), text, font=font, fill="white")

    with canvas(square_oled) as draw:
        centered_text(draw, "POWER ONLINE", 64, 1)

        for x, label, value, maximum, readout in dials:
            y = 28
            radius = 13
            draw.arc(
                (x - radius, y - radius, x + radius, y + radius),
                start=135,
                end=405,
                fill="white",
            )

            angle = math.radians(135 + 270 * value / maximum)
            tip_x = x + round(10 * math.cos(angle))
            tip_y = y + round(10 * math.sin(angle))
            draw.line((x, y, tip_x, tip_y), fill="white")
            draw.rectangle((x - 1, y - 1, x + 1, y + 1), fill="white")

            centered_text(draw, readout, x, 43)
            centered_text(draw, label, x, 53)


def configure_led_channel(index, pin, count, brightness=LED_BRIGHTNESS):
    channel = ws.ws2811_channel_get(led_controller, index)
    ws.ws2811_channel_t_gpionum_set(channel, pin)
    ws.ws2811_channel_t_count_set(channel, count)
    ws.ws2811_channel_t_invert_set(channel, 0)
    ws.ws2811_channel_t_brightness_set(channel, brightness)
    ws.ws2811_channel_t_strip_type_set(channel, ws.WS2811_STRIP_GRB)
    return channel


def init_led_grid():
    global led_grid

    led_grid = configure_led_channel(
        GRID_CHANNEL, GRID_PIN, GRID_COUNT, GRID_BRIGHTNESS
    )


'''
def update_led_grid(lit_count=GRID_COUNT):

    offset = int((time.monotonic() - started_at) / FRAME_DELAY)
    band_width = 5

    for row in range(GRID_HEIGHT):
        for column in range(GRID_WIDTH):
            if GRID_SERPENTINE and row % 2 == 1:
                pixel = row * GRID_WIDTH + (GRID_WIDTH - 1 - column)
            else:
                pixel = row * GRID_WIDTH + column

            band = (column + row - offset) // band_width
            color = GRID_WAVE_COLORS[band % len(GRID_WAVE_COLORS)]
            ws.ws2811_led_set(led_grid, pixel, color if pixel < lit_count else 0)
'''

def update_led_grid(lit_count=GRID_COUNT):
    elapsed = time.monotonic() - started_at

    blue_background = Color(0, 0, 10)
    blue_on = Color(0, 0, 30)
    red_background = Color(10, 0, 0)
    red_on = Color(30, 0, 0)

    # Fill and drain the battery over 12 seconds.
    charge = round(3.5 - 2.5 * math.cos(math.tau * elapsed / 12))

    # Move the highlight to the next indicator once a second.
    active_indicator = int(elapsed) % 3

    wave = [
        round(3.5 + 2.5 * math.sin(column * 0.75 - elapsed * 1.5))
        for column in range(10)
    ]

    for pixel in range(GRID_COUNT):
        if pixel >= lit_count:
            ws.ws2811_led_set(led_grid, pixel, 0)
            continue

        column, row = divmod(pixel, GRID_HEIGHT)
        if GRID_SERPENTINE and column % 2 == 1:
            row = GRID_HEIGHT - 1 - row

        # Left window: blue battery.
        if column < 11:
            color = blue_background

            if 1 <= column <= 8 and 1 <= row <= 6:
                if column in (1, 8) or row in (1, 6):
                    color = blue_on
                elif column < 2 + charge:
                    color = blue_on
            elif column == 9 and row in (3, 4):
                color = blue_on

        # Middle window: red scrolling waveform.
        elif column < 21:
            color = red_background
            x = column - 11
            current_y = wave[x]
            previous_y = wave[max(0, x - 1)]

            if min(previous_y, current_y) <= row <= max(previous_y, current_y):
                color = red_on

        # Right window: blue indicators, one active at a time.
        else:
            color = blue_background
            x = column - 21
            start_x = (1, 4, 7)[active_indicator]

            if start_x <= x < start_x + 2 and 2 <= row <= 5:
                color = blue_on

        ws.ws2811_led_set(led_grid, pixel, color)




def init_led_strip():
    global led_strip

    led_strip = configure_led_channel(STRIP_CHANNEL, STRIP_PIN, STRIP_COUNT, STRIP_BRIGHTNESS)


def update_led_strip(lit_count=STRIP_COUNT):
    for pixel in range(STRIP_COUNT):
        color = LED_BLUE if pixel < lit_count else 0
        ws.ws2811_led_set(led_strip, pixel, color)


def init_led_outputs():
    global led_controller, led_controller_started

    led_controller = ws.new_ws2811_t()
    ws.ws2811_t_freq_set(led_controller, 800000)
    ws.ws2811_t_dmanum_set(led_controller, LED_DMA)

    init_led_grid()
    init_led_strip()

    result = ws.ws2811_init(led_controller)
    if result != 0:
        message = ws.ws2811_get_return_t_str(result)
        raise RuntimeError(f"LED initialization failed: {message}")

    led_controller_started = True


def render_led_outputs():
    result = ws.ws2811_render(led_controller)
    if result != 0:
        message = ws.ws2811_get_return_t_str(result)
        raise RuntimeError(f"LED update failed: {message}")


def main():
    update_wide_oled()
    update_square_oled()
    update_led_grid()
    update_led_strip()
    render_led_outputs()


def run():
    init_wide_oled()
    init_square_oled()
    init_led_outputs()

    print("Both OLEDs, grid, and strip are running. Press Ctrl+C to stop.", flush=True)

    while True:
        main()
        time.sleep(FRAME_DELAY)


def clear_led_outputs():
    if led_controller is None:
        return

    try:
        if led_controller_started:
            try:
                update_led_grid(0)
                update_led_strip(0)
                render_led_outputs()
                ws.ws2811_wait(led_controller)
            finally:
                ws.ws2811_fini(led_controller)
    finally:
        ws.delete_ws2811_t(led_controller)


def clear_oleds():
    for channel, oled in (
        (WIDE_OLED_CHANNEL, wide_oled),
        (SQUARE_OLED_CHANNEL, square_oled),
    ):
        if oled is not None:
            bus.write_byte(TCA_ADDRESS, 1 << channel)
            oled.clear()


if __name__ == "__main__":
    with SMBus(1) as bus:
        started_at = time.monotonic()
        try:
            run()
        except KeyboardInterrupt:
            print("\nPoster stopped.")
        finally:
            try:
                clear_led_outputs()
            finally:
                clear_oleds()