import { ScrollView, StyleSheet } from 'react-native'
import { AccountDevicesSection } from '../dolphin-account/AccountDevicesSection'
import { useDolphinAccountState } from '../dolphin-account/dolphin-account-state'
import { MobileHomeEmptyState } from './MobileHomeEmptyState'

/** Home with no paired desktop: the account's desktops first, QR pairing for everyone else. */
export function MobileHomeEmptyWithAccount(props: {
  bottomInset: number
  contentMaxWidth: number
  isWideLayout: boolean
  onPairDesktop: () => void
  onOpenWelcome: () => void
}) {
  const account = useDolphinAccountState()
  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingBottom: props.bottomInset + 24 },
        props.isWideLayout && {
          maxWidth: props.contentMaxWidth,
          width: '100%',
          alignSelf: 'center'
        }
      ]}
    >
      <AccountDevicesSection
        pairedPublicKeys={[]}
        onPairWithQr={props.onPairDesktop}
        onOpenWelcome={props.onOpenWelcome}
      />
      {account.status === 'signed-in' ? null : (
        <MobileHomeEmptyState
          bottomInset={0}
          contentMaxWidth={props.contentMaxWidth}
          isWideLayout={false}
          onPairDesktop={props.onPairDesktop}
        />
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  content: { flexGrow: 1 }
})
