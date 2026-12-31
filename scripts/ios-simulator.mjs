import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { resolve } from 'node:path'

// Respect an explicitly selected Xcode, including a versioned CI installation.
// On Macs using the standalone Command Line Tools, select Xcode for this process only.
const env = { ...process.env }
const run = (bin, args, capture = false) =>
  execFileSync(bin, args, {
    env,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
  })
if (
  !env.DEVELOPER_DIR &&
  run('xcode-select', ['-p'], true).trim() === '/Library/Developer/CommandLineTools'
) {
  env.DEVELOPER_DIR = '/Applications/Xcode.app/Contents/Developer'
}
const sim = (...args) => run('xcrun', ['simctl', ...args])
const prebuilt = process.argv.includes('--test-without-building')
const { appId } = JSON.parse(readFileSync('capacitor.config.json', 'utf8'))
const derived = resolve('tmp/ios-build')
const { devices } = JSON.parse(run('xcrun', ['simctl', 'list', 'devices', 'available', '-j'], true))
const phones = Object.entries(devices)
  .filter(([runtime]) => Number(runtime.match(/\.iOS-(\d+)/)?.[1]) >= 17)
  .sort(([a], [b]) => b.localeCompare(a, 'en', { numeric: true }))
  .flatMap(([runtime, items]) =>
    items.filter((device) => device.name.startsWith('iPhone')).map((device) => ({ ...device, runtime })),
  )
// Xcode lists the Duo under a device-specific runtime (e.g. iOS-27-2-iPhone19-4).
// Prefer the newest runtime with a standard Pro when nothing is running.
const phone = env.IOS_SIMULATOR_UDID
  ? phones.find((device) => device.udid === env.IOS_SIMULATOR_UDID)
  : (phones.find((device) => device.state === 'Booted') ??
    phones.find((device) => /^iPhone \d+ Pro$/.test(device.name)) ??
    phones[0])
if (!phone)
  throw Error(
    'No matching iPhone. Install an iOS 17 or newer simulator in Xcode and check IOS_SIMULATOR_UDID.',
  )
console.log('Using', phone.name, phone.runtime, phone.udid)
const build = [
  '-project',
  'ios/App/App.xcodeproj',
  '-scheme',
  'App',
  '-configuration',
  'Debug',
  '-destination',
  'platform=iOS Simulator,id=' + phone.udid,
  '-derivedDataPath',
  derived,
]
if (process.argv.includes('--build-for-testing')) {
  // CI saves the app even if the simulator service later fails to launch.
  run('xcodebuild', [...build, 'build-for-testing'])
} else if (prebuilt || process.argv.includes('--test')) {
  // xcodebuild test manages simulator startup. A separate bootstatus call
  // can stall before compilation on a fresh simulator during data migration.
  mkdirSync('tmp/ios-results', { recursive: true })
  const dir = mkdtempSync('tmp/ios-results/run-')
  const result = dir + '/ParticleCrusher.xcresult'
  try {
    run('xcodebuild', [
      ...build,
      '-parallel-testing-enabled',
      'NO',
      '-resultBundlePath',
      result,
      prebuilt ? 'test-without-building' : 'test',
    ])
  } finally {
    if (existsSync(result)) {
      console.log('Simulator test report:', result)
      run('xcrun', [
        'xcresulttool',
        'export',
        'attachments',
        '--path',
        result,
        '--output-path',
        dir + '/screenshots',
      ])
    }
  }
} else {
  run('xcodebuild', [...build, 'build'])
  sim('bootstatus', phone.udid, '-b')
  sim('install', phone.udid, derived + '/Build/Products/Debug-iphonesimulator/App.app')
  sim('launch', '--terminate-running-process', phone.udid, appId)
  const deviceHub = resolve(run('xcode-select', ['-p'], true).trim(), '../Applications/DeviceHub.app')
  if (existsSync(deviceHub)) {
    // Xcode 27 moved the simulator window to Device Hub.
    run('open', ['-a', deviceHub, 'devices://device/open?id=' + phone.udid])
  } else {
    run('open', ['-a', 'Simulator', '--args', '-CurrentDeviceUDID', phone.udid])
  }
}
