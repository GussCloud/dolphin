import { useLocalSearchParams } from 'expo-router'
import { firstParam } from '../../../../src/navigation/route-param-reader'
import { ProjectTeammatesScreen } from '../../../../src/project-deck/ProjectTeammatesScreen'

export default function ProjectTeammatesRoute() {
  const params = useLocalSearchParams<{
    hostId?: string | string[]
    projectKey?: string | string[]
  }>()
  return (
    <ProjectTeammatesScreen
      hostId={firstParam(params.hostId)}
      projectKey={firstParam(params.projectKey)}
    />
  )
}
