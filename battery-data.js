function registersToBuffer(registers) {
  const buffer = Buffer.alloc(registers.length * 2);

  for (let index = 0; index < registers.length; index += 1) {
    buffer.writeUInt16BE(registers[index], index * 2);
  }

  return buffer;
}

function parseBatteryBuffer(buffer) {
  const isCharging = buffer.readInt16BE(1 * 2) === 1;
  const isDischarging = buffer.readInt16BE(2 * 2) === 1;

  let status = "idle";
  if (isDischarging) status = "discharging";
  if (isCharging) status = "charging";

  return {
    soc: buffer.readInt16BE(0 * 2) / 100.0,
    isCharging,
    isDischarging,
    status,
    maxVoltage: buffer.readInt16BE(3 * 2) / 100.0,
    minVoltage: buffer.readInt16BE(4 * 2) / 100.0,
    maxTemp: buffer.readInt16BE(5 * 2) / 10.0,
    minTemp: buffer.readInt16BE(6 * 2) / 10.0,
    activePower: buffer.readInt32BE(7 * 2) / 100.0,
    dailyCharge: Number(buffer.readBigInt64BE(13 * 2)),
    dailyDischarge: Number(buffer.readBigInt64BE(17 * 2)),
    totalCharge: Number(buffer.readBigInt64BE(21 * 2)),
    totalDischarge: Number(buffer.readBigInt64BE(25 * 2)),
    meterPower: Number(buffer.readBigInt64BE(29 * 2)),
  };
}

function parseBatteryRegisters(registers) {
  return parseBatteryBuffer(registersToBuffer(registers));
}

module.exports = {
  parseBatteryBuffer,
  parseBatteryRegisters,
  registersToBuffer,
};
