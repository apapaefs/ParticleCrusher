import { App } from '@capacitor/app'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

// Keep the event and camera in place. The player can resume on return.
export function onInactive(pause: () => void) {
  void App.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) pause()
  })
}

let sharing = false

// Pass a file URL to the iOS share sheet so Save to Files keeps the
// original HepMC extension and the complete event record.
export async function shareEvent(filename: string, data: string) {
  if (sharing) return
  sharing = true
  const file = { path: filename, directory: Directory.Cache }
  try {
    const { uri } = await Filesystem.writeFile({ ...file, data, encoding: Encoding.UTF8 })
    try {
      await Share.share({ files: [uri], title: filename })
    } catch (error) {
      if (!(error instanceof Error && error.message === 'Share canceled')) throw error
    } finally {
      await Filesystem.deleteFile(file).catch(() => {})
    }
  } finally {
    sharing = false
  }
}
