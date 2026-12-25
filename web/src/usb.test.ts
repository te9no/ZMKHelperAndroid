import { afterEach, describe, expect, it, vi } from "vitest";
import { CdcConsole } from "./usb";

afterEach(() => vi.unstubAllGlobals());

function fakeDevice(options: { failOpen?: boolean } = {}) {
  let fail: ((error: Error) => void) | undefined;
  const alternate = (interfaceClass: number, endpoints: unknown[] = []) => ({ alternateSetting: 0, interfaceClass, endpoints });
  const cdc = alternate(2);
  const data = alternate(10, [{ endpointNumber: 1, direction: "in", type: "bulk" }]);
  return {
    productName: "Test", vendorId: 1, productId: 2, opened: false,
    configuration: { configurationValue: 1, interfaces: [
      { interfaceNumber: 0, alternate: cdc, alternates: [cdc] }, { interfaceNumber: 1, alternate: data, alternates: [data] },
    ] },
    async open() { this.opened = true; },
    async close() { this.opened = false; fail?.(new Error("closed")); },
    async selectConfiguration() {}, async selectAlternateInterface() {},
    async claimInterface() { if (options.failOpen) throw new Error("busy"); },
    async controlTransferOut() {},
    transferIn: () => new Promise((_, reject) => { fail = reject; }),
    unplug() { this.opened = false; fail?.(new Error("gone")); },
  };
}

const useDevices = (...devices: unknown[]) => vi.stubGlobal("navigator", { usb: { requestDevice: async () => devices.shift() } });
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe("CDC console", () => {
  it("reports an unplugged device", async () => {
    const device = fakeDevice();
    useDevices(device);
    const cdc = new CdcConsole();
    cdc.onClose = vi.fn();
    await cdc.connect(115200, () => undefined);
    expect(cdc.connected).toBe(true);
    device.unplug();
    await settle();
    expect(cdc.connected).toBe(false);
    expect(cdc.onClose).toHaveBeenCalledTimes(1);
  });

  it("closes the previous device on reconnect without ending the new session", async () => {
    const first = fakeDevice();
    const second = fakeDevice();
    useDevices(first, second);
    const cdc = new CdcConsole();
    cdc.onClose = vi.fn();
    const log = vi.fn();
    await cdc.connect(115200, log);
    await cdc.connect(115200, log);
    await settle();
    expect(first.opened).toBe(false);
    expect(second.opened).toBe(true);
    expect(cdc.connected).toBe(true);
    expect(cdc.onClose).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  it("releases the device when setup fails", async () => {
    const device = fakeDevice({ failOpen: true });
    useDevices(device);
    const cdc = new CdcConsole();
    await expect(cdc.connect(115200, () => undefined)).rejects.toThrow("busy");
    expect(device.opened).toBe(false);
    expect(cdc.connected).toBe(false);
  });
});
