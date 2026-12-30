import type { Component } from '../domain/component';
import { normalize } from '../domain/text';

const files = import.meta.glob<string>('./pecas/*.svg', { eager: true, query: '?url', import: 'default' });
export const drawing = (name: string) => files[`./pecas/${name}.svg`]!;

/** Peças reconhecidas pela referência. O texto chega sem acentos e só com letras e números. */
const BY_REFERENCE: [RegExp, string][] = [
  [/cheapyellow|cyd|esp322432/, 'esp32-display'],
  [/xiao.*esp32/, 'xiao-esp32c3'], [/xiao/, 'xiao'],
  [/lolin32|lolind32/, 'lolin32'], [/esp32/, 'esp32'],
  [/d1mini|wemosd1|esp8266|nodemcu/, 'd1-mini'],
  [/raspberry.*zero|rpizero|pizero/, 'raspberry-zero'],
  [/arduinomkr|mkrwan/, 'arduino-mkr'], [/arduinonano/, 'arduino-nano'], [/promicro|arduinomicro/, 'pro-micro'],
  [/arduinouno|unor3/, 'arduino-uno'], [/digispark/, 'digispark'],
  [/nrf24/, 'nrf24l01'], [/rfm9[568]/, 'rfm95'], [/rfm69/, 'rfm69'], [/hc0[56]/, 'bluetooth'],
  [/w5500|wiz5|enc28j60/, 'ethernet'], [/rc522/, 'rc522'], [/fs1000|433.*(tx|transm)/, 'radio-433-tx'], [/433/, 'radio-433-rx'],
  [/vs1838|1838b/, 'vs1838b'], [/tsop/, 'tsop'], [/ttp223/, 'ttp223'], [/teclado|keypad/, 'teclado'],
  [/pca9685/, 'pca9685'], [/pcm5102/, 'pcm5102'], [/buzzer/, 'buzzer'], [/placaperfurada|protoboardperfurada|veroboard/, 'placa-perfurada'],
  [/conversor.*nivel|levelshifter|levelconverter/, 'conversor-nivel'], [/powerboost/, 'powerboost'],
  [/(modulo|leitor|slot).*sd|sdcard(module|slot)/, 'modulo-sd'], [/microsd|cartaosd/, 'microsd'],
  [/painelsolar|solar/, 'painel-solar'],
  [/hcsr04|ultrassonico/, 'hc-sr04'], [/adxl345/, 'adxl345'], [/mpu(6050|6500|92)/, 'mpu'], [/ds3231/, 'ds3231'], [/ds1307|tinyrtc/, 'tinyrtc'],
  [/tsl2561|bh1750/, 'tsl2561'], [/ldr|fotorresistor|gl55/, 'ldr'], [/mpr121/, 'mpr121'], [/tca9548/, 'tca9548a'], [/vl6180|vl53/, 'vl6180'],
  [/rcwl/, 'rcwl-0516'], [/sr501|pir/, 'pir'], [/reed/, 'reed'],
  [/ds18b20/, 'ds18b20'], [/tmp36|^lm35/, 'tmp36'], [/dht(11|22)|am2302/, 'dht'], [/bm[ep]280/, 'bmp280'], [/bme680/, 'bme680'], [/si7021|htu21/, 'si7021'],
  [/nivel.*agua|sensor.*agua/, 'sensor-agua'], [/hx711|celuladecarga/, 'hx711'],
  [/ws2812|neopixel/, 'ws2812b'],
];

const SENSOR_ICONS: [RegExp, string][] = [
  [/umidade/, 'icone-umidade'], [/temperatura/, 'icone-temperatura'], [/luz/, 'icone-luz'],
  [/movimento/, 'icone-movimento'], [/pressao/, 'icone-pressao'], [/aceleracao/, 'icone-aceleracao'],
];

export const text = (c: Pick<Component, 'specs'>, key: string) => {
  const v = c.specs[key];
  return typeof v === 'string' ? normalize(v) : '';
};

/** Desenho pronto que corresponde à peça, se houver. As demais são desenhadas em `Part`. */
export function drawingFor(c: Component): string | null {
  const known = ['sensor', 'modulo', 'display', 'motor', 'fonte', 'outro', 'led'].includes(c.type);
  const ref = normalize(c.reference).replace(/[^a-z0-9]/g, '');
  const hit = known && BY_REFERENCE.find(([re]) => re.test(ref));
  if (hit) return hit[1];
  const kind = text(c, 'subtipo');
  switch (c.type) {
    case 'sensor': return SENSOR_ICONS.find(([re]) => re.test(text(c, 'grandeza')))?.[1] ?? 'icone-sensor';
    case 'modulo': return /rele/.test(`${ref}${text(c, 'funcao')}`) ? 'rele-modulo' : null;
    case 'led': return /enderecavel/.test(kind) ? 'ws2812b' : null;
    case 'chave': return /deslizante/.test(kind) ? 'chave-deslizante' : null;
    case 'conector': return /jst/.test(kind) ? 'jst' : null;
    case 'display':
      if (/oled/.test(kind + ref)) return 'oled';
      if (/tft/.test(kind + ref)) return 'tft';
      return /segmentos|matriz|paper/.test(kind) ? null : 'lcd-16x2';
    case 'motor':
      if (/servo|^(sg|mg)\d/.test(kind + ref)) return 'servo';
      if (/vibracao/.test(kind)) return 'motor-vibracao';
      return /passo|ventoinha|solenoide|bomba/.test(kind) ? null : 'motor-dc';
    case 'fonte': return kind === 'bateria' ? 'bateria-litio' : null;
    default: return null;
  }
}
