# poster-v1

An interactive LEGO poster using LEGO bricks, Raspberry Pi, BrickPi and a series of components. 

![Poster City](_readme/poster-city.jpeg)

![Poster Rectangle](_readme/poster-rectangle.jpeg)

![Poster Square](_readme/poster-square.jpeg)

![Room Corner](_readme/room-corner.jpeg)

![Room Lights](_readme/room-lights.jpeg)

1. Install wtype and open Labwc’s configuration on delta:
sudo apt install wtype
mkdir -p ~/.config/labwc
cp -n /etc/xdg/labwc/rc.xml ~/.config/labwc/rc.xml
nano ~/.config/labwc/rc.xml

Inside the existing <keyboard> section, add this shortcut if A-W-h is available:
<keybind key="A-W-h">
  <action name="HideCursor" />
</keybind>