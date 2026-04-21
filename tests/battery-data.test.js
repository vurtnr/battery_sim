const assert = require("node:assert/strict");
const { describe, test } = require("node:test");

const { parseBatteryBuffer, registersToBuffer } = require("../battery-data");

function buildRegisters(values) {
  const registers = new Array(33).fill(0);
  const buffer = Buffer.alloc(registers.length * 2);

  buffer.writeInt16BE(values.soc, 0 * 2);
  buffer.writeInt16BE(values.isCharging, 1 * 2);
  buffer.writeInt16BE(values.isDischarging, 2 * 2);
  buffer.writeInt16BE(values.maxVoltage, 3 * 2);
  buffer.writeInt16BE(values.minVoltage, 4 * 2);
  buffer.writeInt16BE(values.maxTemp, 5 * 2);
  buffer.writeInt16BE(values.minTemp, 6 * 2);
  buffer.writeInt32BE(values.activePower, 7 * 2);
  buffer.writeBigInt64BE(BigInt(values.dailyCharge), 13 * 2);
  buffer.writeBigInt64BE(BigInt(values.dailyDischarge), 17 * 2);
  buffer.writeBigInt64BE(BigInt(values.totalCharge), 21 * 2);
  buffer.writeBigInt64BE(BigInt(values.totalDischarge), 25 * 2);
  buffer.writeBigInt64BE(BigInt(values.meterPower), 29 * 2);

  for (let index = 0; index < registers.length; index += 1) {
    registers[index] = buffer.readUInt16BE(index * 2);
  }

  return registers;
}

describe("registersToBuffer", () => {
  test("packs holding registers as big-endian values", () => {
    const buffer = registersToBuffer([0x1234, 0xabcd]);

    assert.equal(
      buffer.equals(Buffer.from([0x12, 0x34, 0xab, 0xcd])),
      true,
    );
  });
});

describe("parseBatteryBuffer", () => {
  test("decodes simulator registers into frontend-friendly JSON", () => {
    const registers = buildRegisters({
      soc: 9550,
      isCharging: 0,
      isDischarging: 1,
      maxVoltage: 340,
      minVoltage: 332,
      maxTemp: 286,
      minTemp: 274,
      activePower: 249876,
      dailyCharge: 0,
      dailyDischarge: 0,
      totalCharge: 100000,
      totalDischarge: 150000,
      meterPower: 2450,
    });

    const snapshot = parseBatteryBuffer(registersToBuffer(registers));

    assert.deepEqual(snapshot, {
      soc: 95.5,
      isCharging: false,
      isDischarging: true,
      status: "discharging",
      maxVoltage: 3.4,
      minVoltage: 3.32,
      maxTemp: 28.6,
      minTemp: 27.4,
      activePower: 2498.76,
      dailyCharge: 0,
      dailyDischarge: 0,
      totalCharge: 100000,
      totalDischarge: 150000,
      meterPower: 2450,
    });
  });
});
