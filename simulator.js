const ModbusRTU = require("modbus-serial");

// 分配 100 个寄存器的内存池 (200 字节)，足够容纳点表的所有数据
const memoryBuffer = Buffer.alloc(200);
let serverTCP = null;

// =========================================
// 仿真状态与物理常量初始化
// =========================================
let state = {
  soc: 95.5,
  targetPower: 2500.0, // 接收到的电网/控制器调度指令 (kW)
  actualPower: 0.0, // 电池实际执行的有功功率 (kW)

  totalCharge: 100000, // 累计充电 (kWh)
  totalDischarge: 150000, // 累计放电 (kWh)
  systemCapacityKwh: 10000.0,

  // 热力学与电气物理状态
  baseTemp: 25.0,
  currentTemp: 25.0,
  coolingActive: false,
  hvacPowerKw: 50.0, // 液冷空调额定功耗 50kW

  // 电芯动态状态
  cellVoltage: 3.35, // 当前单体平均电压
  voltageSpread: 0.015, // 当前电芯最大最小压差
  tempSpread: 0.5, // 当前电芯最大最小温差
};

// 核心循环更新函数 (1Hz)
function updateSimulation() {
  // 1. 动态降额逻辑 (Derating)
  // 如果SOC极低还不让放电，SOC极高不让充电
  state.actualPower = state.targetPower;
  if (state.soc < 5.0 && state.targetPower > 0) state.actualPower = 0; // 空电保护
  if (state.soc > 98.0 && state.targetPower < 0) state.actualPower = 0; // 满电保护

  // 加入微小扰动
  const powerJitter =
    state.actualPower === 0 ? 0 : state.actualPower + (Math.random() * 10 - 5);

  // =========================================
  // 🔌 2. 真实电气模型 (OCV + 内阻压降)
  // =========================================
  // a. OCV (开路电压): 磷酸铁锂简单曲线拟合 (3.1V - 3.45V)
  const ocv = 3.1 + (state.soc / 100.0) * 0.35;

  // b. 内阻压降 (IR Drop): 功率越大，压降越狠 (放电拉低电压，充电推高电压)
  const maxPower = 5000.0; // 5MW
  const irDrop = (powerJitter / maxPower) * 0.2; // 最大功率时产生 0.2V 的偏离

  state.cellVoltage = ocv - irDrop;

  // c. 电芯极化效应 (大电流拉大压差，静置缩小压差)
  const targetVoltageSpread = Math.abs(powerJitter) > 0 ? 0.04 : 0.01;
  state.voltageSpread += (targetVoltageSpread - state.voltageSpread) * 0.1; // 平滑过渡

  const maxVoltage = state.cellVoltage + state.voltageSpread;
  const minVoltage = state.cellVoltage - state.voltageSpread;

  // =========================================
  // 🌡️ 3. 真实热力学与辅电模型
  // =========================================
  const powerKw = Math.abs(powerJitter);
  const heatGeneration = (powerKw / 1000.0) * 0.06; // 发热量
  const passiveCooling = (state.currentTemp - state.baseTemp) * 0.01;

  if (state.currentTemp > 35.0) state.coolingActive = true;
  if (state.currentTemp < 28.0) state.coolingActive = false;

  let activeCooling = 0;
  let currentHvacPower = 0;
  if (state.coolingActive) {
    activeCooling = 0.2;
    currentHvacPower = state.hvacPowerKw; // 空调耗电 50kW
  }

  state.currentTemp += heatGeneration - passiveCooling - activeCooling;

  // 大功率发热会拉大温差
  const targetTempSpread = (powerKw / maxPower) * 2.0 + 0.5;
  state.tempSpread += (targetTempSpread - state.tempSpread) * 0.05;

  const maxTemp = state.currentTemp + state.tempSpread;
  const minTemp = state.currentTemp - state.tempSpread;

  // =========================================
  // 🔋 4. 带充放电效率的能量积分 (含辅电计算)
  // =========================================
  const efficiency = 0.95; // 单向转换效率 95%
  const energyPerSecond = powerKw / 3600.0;

  if (powerJitter > 0) {
    // 放电: 电池实际失去的能量要多于电网得到的能量
    const batteryDischarge = energyPerSecond / efficiency;
    state.totalDischarge += energyPerSecond;
    state.soc -= (batteryDischarge / state.systemCapacityKwh) * 100;
  } else if (powerJitter < 0) {
    // 充电: 电池实际存入的能量少于电网抽取的能量
    const batteryCharge = energyPerSecond * efficiency;
    state.totalCharge += energyPerSecond;
    state.soc += (batteryCharge / state.systemCapacityKwh) * 100;
  }

  // =========================================
  // ⚡ 5. 用户侧电表功率计算 (并网点)
  // =========================================
  // 电表功率 = 电池侧调度功率 + 场站自耗电(空调)
  // 放电时，空调消耗了部分电量，卖给电网的钱变少了；充电时，买的电要额外带上空调的份。
  let meterPower = powerJitter;
  if (powerJitter > 0) meterPower -= currentHvacPower;
  if (powerJitter <= 0) meterPower -= currentHvacPower; // 负数(充电)越来越负

  // =========================================
  // 💾 6. 写入 Modbus Buffer (严密映射)
  // =========================================
  memoryBuffer.writeInt16BE(Math.round(state.soc * 100), 0 * 2);
  memoryBuffer.writeInt16BE(powerJitter < 0 ? 1 : 0, 1 * 2);
  memoryBuffer.writeInt16BE(powerJitter > 0 ? 1 : 0, 2 * 2);

  // 电压写入 (x100)
  memoryBuffer.writeInt16BE(Math.round(maxVoltage * 100), 3 * 2);
  memoryBuffer.writeInt16BE(Math.round(minVoltage * 100), 4 * 2);

  // 温度写入 (x10)
  memoryBuffer.writeInt16BE(Math.round(maxTemp * 10), 5 * 2);
  memoryBuffer.writeInt16BE(Math.round(minTemp * 10), 6 * 2);

  // 功率写入 (x100) - 这里传给控制器的是电池侧系统功率
  const powerScaled = Math.round(powerJitter * 100);
  memoryBuffer.writeInt32BE(powerScaled, 7 * 2);
  memoryBuffer.writeInt32BE(0, 9 * 2);
  memoryBuffer.writeInt32BE(Math.abs(powerScaled), 11 * 2);

  memoryBuffer.writeBigInt64BE(BigInt(0), 13 * 2);
  memoryBuffer.writeBigInt64BE(BigInt(0), 17 * 2);
  memoryBuffer.writeBigInt64BE(BigInt(Math.floor(state.totalCharge)), 21 * 2);
  memoryBuffer.writeBigInt64BE(
    BigInt(Math.floor(state.totalDischarge)),
    25 * 2,
  );

  // 地址29: 用户侧电表实际功率 (并网点包含自耗电的真实功率)
  memoryBuffer.writeBigInt64BE(BigInt(Math.round(meterPower)), 29 * 2);
}

function startServer() {
  const PORT = 1502; // 回到 yaml 配置的端口

  const vector = {
    getHoldingRegister: function (addr, unitID) {
      if (addr * 2 >= memoryBuffer.length) return 0;
      return memoryBuffer.readUInt16BE(addr * 2);
    },
  };

  serverTCP = new ModbusRTU.ServerTCP(vector, {
    host: "0.0.0.0",
    port: PORT,
    unitID: 1,
  });

  serverTCP.on("initialized", function () {
    console.log(`[🚀] 5MW 数字孪生储能模拟器已启动，监听端口: ${PORT}`);
    setInterval(updateSimulation, 1000); // 1Hz 时钟滴答
    updateSimulation();
  });

  serverTCP.on("socketError", (err) =>
    console.error("Socket Error:", err.message),
  );
  serverTCP.on("error", (err) => console.error("Server Error:", err.message));
}

startServer();
