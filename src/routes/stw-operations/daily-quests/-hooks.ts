import type {
  AutoRerollConfig,
  AutoRerollSummaryResult,
  DailyQuestsAccountData,
  DailyQuestsAutomationConfig,
} from '../../../types/daily-quests'

import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useAccountSelectorData } from '../../../components/selectors/accounts/hooks'

import {
  useGetDailyQuestsActions,
  useGetDailyQuestsData,
} from '../../../hooks/stw-operations/daily-quests'
import { useGetAccounts } from '../../../hooks/accounts'

import { useDailyQuestsStore } from '../../../state/stw-operations/daily-quests'

import { toast } from '../../../lib/notifications'

export function useDailyQuestsData() {
  const { t } = useTranslation(['stw-operations', 'general'])

  const [isLoading, setIsLoading] = useState(false)
  const [isAutoRerolling, setIsAutoRerolling] = useState(false)
  const [isClaiming, setIsClaiming] = useState(false)
  const [automation, setAutomation] =
    useState<DailyQuestsAutomationConfig | null>(null)
  const claimedAccounts = useRef<ReturnType<typeof getAccounts>>([])
  const [rerollingQuest, setRerollingQuest] = useState<
    | {
        accountId: string
        questId: string
      }
    | null
  >(null)
  const [dailyQuests, setDailyQuests] = useState<
    Array<DailyQuestsAccountData>
  >([])

  const { accountList } = useGetAccounts()
  const { selectedAccounts, selectedTags } = useGetDailyQuestsData()
  const {
    dailyQuestsUpdateAccounts,
    dailyQuestsUpdateTags,
    rawDailyQuestsUpdateAccounts,
    rawDailyQuestsUpdateTags,
  } = useGetDailyQuestsActions()
  const {
    accounts,
    areThereAccounts,
    isSelectedEmpty,
    parsedSelectedAccounts,
    parsedSelectedTags,
    tags,

    getAccounts,
  } = useAccountSelectorData({
    selectedAccounts,
    selectedTags,
  })

  const fetchButtonIsDisabled =
    isSelectedEmpty || isLoading || !areThereAccounts
  const rerollIsDisabled = rerollingQuest !== null || isLoading
  const claimButtonIsDisabled =
    isSelectedEmpty || isClaiming || isLoading || !areThereAccounts

  /**
   * Automation config (daily-quests.json): restore the saved selection
   */
  useEffect(() => {
    const listener = window.electronAPI.notificationDailyQuestsAutomationLoad(
      async (config) => {
        const current = useDailyQuestsStore.getState()

        if (current.accounts.length <= 0 && current.tags.length <= 0) {
          rawDailyQuestsUpdateAccounts(config.accounts)
          rawDailyQuestsUpdateTags(config.tags)
        }

        setAutomation(config)
      }
    )

    window.electronAPI.dailyQuestsAutomationLoad()

    return () => {
      listener.removeListener()
    }
  }, [])

  /**
   * The automation runs for the accounts selected in this page
   */
  useEffect(() => {
    if (!automation) {
      return
    }

    window.electronAPI.dailyQuestsAutomationUpdate({
      accounts: selectedAccounts,
      tags: selectedTags,
      accountIds: getAccounts().map((account) => account.accountId),
    })
  }, [automation === null, selectedAccounts, selectedTags, accountList])

  useEffect(() => {
    const listener = window.electronAPI.notificationClaimDailyQuests(
      async (total) => {
        setIsClaiming(false)

        toast(t('daily-quests.notifications.claimed', { count: total }))

        // Show the claimed quests
        if (claimedAccounts.current.length > 0) {
          setIsLoading(true)
          window.electronAPI.requestDailyQuests(claimedAccounts.current)
        }
      }
    )

    return () => {
      listener.removeListener()
    }
  }, [])

  useEffect(() => {
    const listener = window.electronAPI.notificationDailyQuests(
      async (value) => {
        setIsLoading(false)
        setDailyQuests(value)
      }
    )

    return () => {
      listener.removeListener()
    }
  }, [])

  useEffect(() => {
    const listener = window.electronAPI.notificationAutoRerollDailyQuests(
      async (summary: AutoRerollSummaryResult) => {
        setIsAutoRerolling(false)
        if (summary.totalRerolled > 0) {
          toast(`Auto-rerolled ${summary.totalRerolled} blacklisted quests across your accounts!`)
          // Reload the list
          const selectedAccounts = getAccounts()
          if (selectedAccounts.length > 0) {
            window.electronAPI.requestDailyQuests(selectedAccounts)
          }
        } else {
          toast('No blacklisted daily quests found on selected accounts.')
        }
      }
    )

    return () => {
      listener.removeListener()
    }
  }, [getAccounts])

  useEffect(() => {
    const listener = window.electronAPI.notificationDailyQuestReroll(
      async (response) => {
        setRerollingQuest(null)

        if (response.success) {
          setDailyQuests((current) =>
            current.map((item) =>
              item.accountId === response.accountId
                ? response.data
                : item
            )
          )

          toast(t('daily-quests.notifications.rerolled'))

          return
        }

        toast(
          response.errorMessage ??
            t('daily-quests.notifications.failed')
        )
      }
    )

    return () => {
      listener.removeListener()
    }
  }, [])

  const handleFetch = () => {
    if (fetchButtonIsDisabled) {
      return
    }

    const selectedAccounts = getAccounts()

    if (selectedAccounts.length <= 0) {
      toast(
        t('form.accounts.no-linked', {
          ns: 'general',
        })
      )

      return
    }

    setIsLoading(true)

    window.electronAPI.requestDailyQuests(selectedAccounts)
  }

  const handleClaim = () => {
    if (claimButtonIsDisabled) {
      return
    }

    const selectedAccounts = getAccounts()

    if (selectedAccounts.length <= 0) {
      toast(
        t('form.accounts.no-linked', {
          ns: 'general',
        })
      )

      return
    }

    claimedAccounts.current = selectedAccounts
    setIsClaiming(true)

    window.electronAPI.claimDailyQuests(selectedAccounts)
  }

  const updateAutomation = (
    partial: Partial<
      Pick<
        DailyQuestsAutomationConfig,
        'autoClaim' | 'autoReplace' | 'replaceQuests'
      >
    >
  ) => {
    setAutomation((current) => (current ? { ...current, ...partial } : current))
    window.electronAPI.dailyQuestsAutomationUpdate(partial)
  }

  const handleUpdateReplaceQuests = (questKeys: Array<string>) => {
    updateAutomation({ replaceQuests: [...new Set(questKeys)] })
  }

  const handleReroll = (accountId: string, questId: string) => {
    if (rerollIsDisabled) {
      return
    }

    const account = accountList[accountId]

    if (!account) {
      toast(t('daily-quests.notifications.failed'))

      return
    }

    setRerollingQuest({
      accountId,
      questId,
    })

    window.electronAPI.rerollDailyQuest(account, questId)
  }

  const handleAutoReroll = (customConfig?: AutoRerollConfig) => {
    const selectedAccounts = getAccounts()
    if (selectedAccounts.length <= 0) {
      toast(
        t('form.accounts.no-linked', {
          ns: 'general',
        })
      )
      return
    }

    setIsAutoRerolling(true)
    window.electronAPI.runAutoRerollDailyQuests(selectedAccounts, customConfig)
  }

  return {
    accounts,
    accountList,
    automation,
    claimButtonIsDisabled,
    dailyQuests,
    fetchButtonIsDisabled,
    isClaiming,
    isLoading,
    isAutoRerolling,
    parsedSelectedAccounts,
    parsedSelectedTags,
    rerollIsDisabled,
    rerollingQuest,
    tags,

    dailyQuestsUpdateAccounts,
    dailyQuestsUpdateTags,
    handleClaim,
    handleFetch,
    handleReroll,
    handleAutoReroll,
    handleUpdateReplaceQuests,
    updateAutomation,
  }
}
