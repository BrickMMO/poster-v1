import time

from smbus2 import SMBus
from luma.core.interface.serial import i2c
from luma.core.render import canvas
from luma.oled.device import ssd1306

I2C_BUS = 1
MUX_ADDRESS = 0x70
MUX_CHANNEL = 7
OLED_ADDRESS = 0x3C

with SMBus(I2C_BUS) as bus:
    bus.write_byte(MUX_ADDRESS, 1 << MUX_CHANNEL)
    print("Selected multiplexer channel 2.")

serial = i2c(port=I2C_BUS, address=OLED_ADDRESS)
display = ssd1306(serial, width=128, height=64)

with canvas(display) as draw:
    draw.rectangle((0, 0, 127, 63), outline="white")
    draw.text((40, 26), "OLED OK", fill="white")

print("Test pattern sent. Press Ctrl+C to quit.")

try:
    while True:
        time.sleep(1)
except KeyboardInterrupt:
    pass
