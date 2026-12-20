import { useLocalSearchParams, useRouter } from 'expo-router'
import { firstParam } from '../src/navigation/route-param-reader'
import { NeedsYouScreen } from '../src/needs-you/NeedsYouScreen'

export default function NeedsYouRoute() {
  const router = useRouter()
  const params = useLocalSearchParams<{ hostId?: string; worktreeId?: string }>()
  const hostId = firstParam(params.hostId)
  const worktreeId = firstParam(params.worktreeId)
  return (
    <NeedsYouScreen
      focusHostId={hostId || undefined}
      focusWorktreeId={worktreeId || undefined}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  )
}
