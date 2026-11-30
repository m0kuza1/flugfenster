#!/usr/bin/env python3
"""Test: Live-Werte per Device/UpdatePCParaInfo (Text, ohne Datei-Upload) auf einer eigenen Test-Uhr."""
import json, sys, time, urllib.request
sys.path.insert(0, '.')
import flugfenster_astrotoo as ff

IP, DEV_ID = "192.168.1.111", 300458647
STATE = ff.HERE / "zustand_livetest.json"


def post(obj):
    req = urllib.request.Request(f"http://{IP}:9000/divoom_api", data=json.dumps(obj, ensure_ascii=False).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read().decode())


def blank_values():
    """Hintergrund mit leeren Wertfeldern: das Gerät schreibt die Werte selbst darüber."""
    ff.km_text = lambda d: ""
    ff.de0 = lambda x: ""
    ff.DIRS8[:] = [""] * 8


def main():
    S = {"lat": 13.7466, "lon": 100.5347, "alt": 30, "rad": 30}
    blank_values()
    img, key, a = ff.frame(S)
    data = ff.jpeg(img)
    dev = ff.Astrotoo(IP)
    items = [
        {"disp": 4, "font": 28, "x": 320, "y": 22, "w": 140, "h": 44, "size": 34, "alig": 1,
         "color_1": "#252940", "color_2": "#000000", "item_id": "lt_time", "image_addr": ""},
    ]
    for i, disp in enumerate((34, 84, 86)):                      # 1., 2., 3. „Data“ aus Net Data
        items.append({"disp": disp, "font": 28, "x": 32 + i * 152, "y": 380, "w": 118, "h": 40, "size": 28,
                      "alig": 0, "color_1": "#252940", "color_2": "#FFFFFF", "item_id": f"lt_d{i}", "image_addr": ""})
    meta = {"Command": "Device/CreateLocalClock", "ReturnCode": 0, "ClockName": "Flugfenster Live-Test",
            "DialAssets": "image", "ItemList": items}
    r = dev.multipart("/create_local_clock", meta, f"lt_{int(time.time())}.jpg", data)
    print("create:", r)
    cid = r.get("ClockId")
    STATE.write_text(json.dumps({"clock_id": cid}))
    time.sleep(3)
    for n in range(3):
        payload = {"Command": "Device/UpdatePCParaInfo", "DeviceId": DEV_ID, "AppName": "Flugfenster",
                   "DispData": [{"AppTitle": "HÖHE", "AppData": f"{2340 + n * 120} m"},
                                {"AppTitle": "ENTFERNUNG", "AppData": f"{3.2 + n * 0.4:.1f} km".replace(".", ",")},
                                {"AppTitle": "RICHTUNG", "AppData": "Osten"}]}
        print("push", n, post(payload))
        if n == 0:
            print("push+clock", post({**payload, "ClockId": cid}))
        time.sleep(4)


if __name__ == "__main__":
    main()
