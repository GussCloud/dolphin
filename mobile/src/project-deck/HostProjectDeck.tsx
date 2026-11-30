import { useMemo } from 'react'
import { RefreshControl, ScrollView, StyleSheet } from 'react-native'
import type { MobileRenderableRepoIcon } from '../host-screen/host-screen-reply-schema'
import { FAB_SIZE } from '../components/NewWorkspaceFab'
import { colors, spacing } from '../theme/mobile-theme'
import { repoColor } from '../worktree/repo-color'
import type { Worktree } from '../worktree/workspace-list-types'
import { buildProjectCards, type ProjectCard } from './project-deck-model'
import { ProjectDeck } from './ProjectDeck'
import { ProjectDeckCard } from './ProjectDeckCard'

const CARD_HEIGHT = 440

/** The phone's host screen: projects as a deck instead of the grouped workspace tree. */
export function HostProjectDeck(props: {
  worktrees: Worktree[]
  now: number
  bottomInset: number
  refreshing: boolean
  onRefresh: () => void
  repoColors: ReadonlyMap<string, string>
  repoIcons: ReadonlyMap<string, MobileRenderableRepoIcon>
  onOpenProject: (card: ProjectCard) => void
}) {
  const cards = useMemo(
    () => buildProjectCards(props.worktrees, props.now),
    [props.worktrees, props.now]
  )
  return (
    <ScrollView
      contentContainerStyle={{ paddingBottom: FAB_SIZE + spacing.xl + props.bottomInset }}
      refreshControl={
        <RefreshControl
          refreshing={props.refreshing}
          onRefresh={props.onRefresh}
          tintColor={colors.textSecondary}
          colors={[colors.textSecondary]}
        />
      }
      style={styles.scroll}
    >
      <ProjectDeck
        items={cards}
        height={CARD_HEIGHT}
        onOpen={props.onOpenProject}
        renderCard={(card) => (
          <ProjectDeckCard
            card={card}
            color={props.repoColors.get(card.repo) ?? repoColor(card.repo)}
            repoIcon={props.repoIcons.get(card.repo) ?? null}
            now={props.now}
          />
        )}
      />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  scroll: { flex: 1 }
})
