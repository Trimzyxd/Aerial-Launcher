import type { SelectOptionGroup } from '../../../components/ui/third-party/extended/input-tags'

import { Cross2Icon, UpdateIcon } from '@radix-ui/react-icons'
import { createRoute } from '@tanstack/react-router'
import {
  CheckSquare,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Save,
  Search,
  Sliders,
  Square,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import dailyQuestsTotal from '../../../data/dailiy-quests.json'
import questRewards from '../../../data/quest-rewards.json'

import { Route as RootRoute } from '../../__root'

import { HomeBreadcrumb } from '../../../components/navigations/breadcrumb/home'
import { AccountSelectors } from '../../../components/selectors/accounts'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '../../../components/ui/breadcrumb'
import { Button } from '../../../components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../../../components/ui/card'
import { Input } from '../../../components/ui/input'
import { Badge } from '../../../components/ui/badge'
import { Switch } from '../../../components/ui/switch'
import { InputTags } from '../../../components/ui/third-party/extended/input-tags'
import { GoToTop } from '../../../components/go-to-top'

import { parseResource } from '../../../lib/parsers/resources'
import { cn, parseCustomDisplayName } from '../../../lib/utils'
import { toast } from '../../../lib/notifications'

import type { AutoRerollConfig } from '../../../types/daily-quests'
import { useDailyQuestsData } from './-hooks'

export const Route = createRoute({
  getParentRoute: () => RootRoute,
  path: '/stw-operations/daily-quests',
  component: () => {
    const { t } = useTranslation(['sidebar'])

    return (
      <>
        <Breadcrumb>
          <BreadcrumbList>
            <HomeBreadcrumb />
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{t('stw-operations.title')}</BreadcrumbPage>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>
                {t('stw-operations.options.daily-quests')}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        <Content />
      </>
    )
  },
})

/**
 * Sections of the "quests to replace" selector
 */
const questSections = [
  'scouting',
  'destroy',
  'extermination',
  'specialist',
  'survivors',
  'others',
] as const

function getQuestSection(questKey: string): (typeof questSections)[number] {
  if (questKey.startsWith('daily_discovery')) {
    return 'scouting'
  }

  if (questKey.startsWith('daily_destroy')) {
    return 'destroy'
  }

  if (questKey.startsWith('daily_huskextermination')) {
    return 'extermination'
  }

  if (questKey.startsWith('daily_mission_specialist')) {
    return 'specialist'
  }

  if (questKey === 'daily_partyof50' || questKey === 'daily_high_priority') {
    return 'survivors'
  }

  return 'others'
}

type QuestReward = {
  quantity: number
  questTemplateId: string
  templateId: string
}

function getQuestReward(templateId: string, founder: boolean) {
  const rewards =
    (questRewards as unknown as Record<string, Array<QuestReward>>)[
      templateId
    ] ?? []
  const mtx = rewards.find(
    (reward) =>
      reward.templateId.toLowerCase() === 'accountresource:currency_mtxswap',
  )

  if (!mtx) {
    return null
  }

  // Founders get V-Bucks, everyone else the same amount of X-Ray Tickets
  return parseResource({
    key: founder
      ? 'AccountResource:currency_mtxswap'
      : 'AccountResource:currency_xrayllama',
    quantity: mtx.quantity,
  })
}

function Content() {
  const { t } = useTranslation(['stw-operations', 'general'])

  const {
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
  } = useDailyQuestsData()

  // Auto-Reroll Configuration State
  const [showSettings, setShowSettings] = useState(false)
  const [rerollLowVBucks, setRerollLowVBucks] = useState(true)
  const [blacklistedIds, setBlacklistedIds] = useState<string[]>([
    'daily_explorezones',
    'daily_partyof50',
    'daily_mission_specialist_anyhero_2',
    'daily_huskextermination_anyhero',
  ])
  const [keywordInput, setKeywordInput] = useState('explore, play with others')
  const [searchQuest, setSearchQuest] = useState('')

  // Helper to persist auto-reroll settings to both localStorage and disk
  const saveConfig = (
    newBlacklist: string[],
    newLowVBucks: boolean,
    newKeywords: string,
    showToast = false
  ) => {
    const config: AutoRerollConfig = {
      enabled: true,
      rerollLowVBucks: newLowVBucks,
      blacklistedQuestIds: newBlacklist,
      customKeywords: newKeywords
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    }

    try {
      localStorage.setItem('aerial_auto_reroll_config', JSON.stringify(config))
    } catch {}

    window.electronAPI.saveAutoRerollConfig(config)
    if (showToast) {
      toast('Auto-reroll rules saved!')
    }
  }

  // Load saved configuration on mount
  useEffect(() => {
    try {
      const cached = localStorage.getItem('aerial_auto_reroll_config')
      if (cached) {
        const parsed = JSON.parse(cached)
        if (Array.isArray(parsed.blacklistedQuestIds)) {
          setBlacklistedIds(parsed.blacklistedQuestIds)
        }
        if (typeof parsed.rerollLowVBucks === 'boolean') {
          setRerollLowVBucks(parsed.rerollLowVBucks)
        }
        if (Array.isArray(parsed.customKeywords)) {
          setKeywordInput(parsed.customKeywords.join(', '))
        }
      }
    } catch {}

    window.electronAPI.getAutoRerollConfig()

    const sub = window.electronAPI.notificationAutoRerollGetConfig(async (cfg) => {
      if (cfg) {
        if (Array.isArray(cfg.blacklistedQuestIds)) {
          setBlacklistedIds(cfg.blacklistedQuestIds)
        }
        if (typeof cfg.rerollLowVBucks === 'boolean') {
          setRerollLowVBucks(cfg.rerollLowVBucks)
        }
        if (Array.isArray(cfg.customKeywords)) {
          setKeywordInput(cfg.customKeywords.join(', '))
        }
        try {
          localStorage.setItem('aerial_auto_reroll_config', JSON.stringify(cfg))
        } catch {}
      }
    })

    return () => {
      sub.removeListener()
    }
  }, [])

  const allQuestsList = useMemo(() => {
    return Object.keys(dailyQuestsTotal)
  }, [])

  const filteredQuestsList = useMemo(() => {
    if (!searchQuest.trim()) return allQuestsList
    const q = searchQuest.toLowerCase()
    return allQuestsList.filter(
      (id) =>
        id.toLowerCase().includes(q) ||
        (t(`daily-quests.quests.${id}`) || '').toLowerCase().includes(q)
    )
  }, [allQuestsList, searchQuest, t])

  const toggleQuest = (id: string) => {
    setBlacklistedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
      saveConfig(next, rerollLowVBucks, keywordInput)
      return next
    })
  }

  const applyPresetTedious = () => {
    const nextIds = [
      'daily_explorezones',
      'daily_partyof50',
      'daily_mission_specialist_anyhero_2',
      'daily_huskextermination_anyhero',
      'daily_mission_specialist_anyhero_1',
    ]
    const nextKeywords = 'explore, play with others'
    setBlacklistedIds(nextIds)
    setKeywordInput(nextKeywords)
    setRerollLowVBucks(true)
    saveConfig(nextIds, true, nextKeywords, true)
  }

  const handleClearAll = () => {
    setBlacklistedIds([])
    saveConfig([], rerollLowVBucks, keywordInput, true)
  }

  const questOption = (questKey: string) => ({
    label: t(`daily-quests.quests.${questKey}`),
    value: questKey,
  })
  const replaceQuests = automation?.replaceQuests ?? []
  // Selected quests leave the menu and show up in the list below it
  const replaceQuestGroups: Array<SelectOptionGroup> = questSections
    .map((section) => ({
      label: t(`daily-quests.automation.sections.${section}`),
      options: Object.keys(dailyQuestsTotal)
        .filter(
          (questKey) =>
            getQuestSection(questKey) === section &&
            !replaceQuests.includes(questKey),
        )
        .map(questOption),
    }))
    .filter((group) => group.options.length > 0)

  return (
    <>
      <div className="flex flex-grow mb-10">
        <div className="flex justify-center w-full">
          <div className="gap-4 grid items-start max-w-2xl w-full xl:grid-cols-2 xl:max-w-6xl">
            <div className="space-y-4">
              <Card className="w-full">
                <CardHeader className="border-b">
                  <CardTitle className="text-lg">
                    {t('daily-quests.select-accounts.title')}
                  </CardTitle>
                  <CardDescription>
                    {t('daily-quests.description')}
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 pt-6">
                  <AccountSelectors
                    accounts={{
                      options: accounts,
                      value: parsedSelectedAccounts,
                    }}
                    tags={{
                      options: tags,
                      value: parsedSelectedTags,
                    }}
                    onUpdateAccounts={dailyQuestsUpdateAccounts}
                    onUpdateTags={dailyQuestsUpdateTags}
                  />
                </CardContent>
                <CardFooter className="flex flex-col sm:flex-row gap-3">
                  <Button
                    className="w-full sm:w-1/2"
                    onClick={handleFetch}
                    disabled={fetchButtonIsDisabled}
                    id="load-dailies-button"
                  >
                    {isLoading ? (
                      <UpdateIcon className="animate-spin" />
                    ) : (
                      t('daily-quests.form.submit-button')
                    )}
                  </Button>

                  <Button
                    variant="secondary"
                    className="w-full sm:w-1/2 flex items-center justify-center gap-2"
                    onClick={() => {
                      saveConfig(blacklistedIds, rerollLowVBucks, keywordInput)
                      const customConfig: AutoRerollConfig = {
                        enabled: true,
                        rerollLowVBucks,
                        blacklistedQuestIds: blacklistedIds,
                        customKeywords: keywordInput
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      }
                      handleAutoReroll(customConfig)
                    }}
                    disabled={fetchButtonIsDisabled || isAutoRerolling}
                  >
                    {isAutoRerolling ? (
                      <UpdateIcon className="animate-spin" />
                    ) : (
                      <RefreshCw className="size-4" />
                    )}
                    Auto-Reroll Blacklisted ({blacklistedIds.length})
                  </Button>
                </CardFooter>
              </Card>

              <Card className="w-full">
                <CardHeader className="border-b">
                  <CardTitle className="text-lg">
                    {t('daily-quests.automation.title')}
                  </CardTitle>
                  <CardDescription>
                    {t('daily-quests.automation.description')}
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-6 space-y-4">
                  <Button
                    className="w-full"
                    onClick={handleClaim}
                    disabled={claimButtonIsDisabled}
                  >
                    {isClaiming ? (
                      <UpdateIcon className="animate-spin" />
                    ) : (
                      t('daily-quests.form.claim-button')
                    )}
                  </Button>
                  <div className="flex items-center justify-between">
                    <span className="pr-5">
                      {t('daily-quests.automation.auto-claim')}
                    </span>
                    <Switch
                      checked={automation?.autoClaim ?? false}
                      disabled={!automation}
                      onCheckedChange={(checked) =>
                        updateAutomation({ autoClaim: checked })
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="pr-5">
                      {t('daily-quests.automation.auto-replace')}
                    </span>
                    <Switch
                      checked={automation?.autoReplace ?? false}
                      disabled={!automation}
                      onCheckedChange={(checked) =>
                        updateAutomation({ autoReplace: checked })
                      }
                    />
                  </div>
                  {automation?.autoReplace && (
                    <div className="space-y-2">
                      <InputTags
                        placeholder={t(
                          'daily-quests.automation.replace-list',
                        )}
                        options={replaceQuestGroups}
                        value={[]}
                        onChange={(values) =>
                          handleUpdateReplaceQuests([
                            ...replaceQuests,
                            ...values.map(({ value }) => value),
                          ])
                        }
                      />
                      {replaceQuests.length > 0 && (
                        <ul className="border divide-y rounded-md">
                          {replaceQuests.map((questKey) => (
                            <li
                              key={questKey}
                              className="flex gap-2 items-center justify-between px-3 py-1.5"
                            >
                              <span className="min-w-0 text-red-400 text-xs truncate">
                                {t(`daily-quests.quests.${questKey}`)}
                              </span>
                              <button
                                type="button"
                                className="flex-shrink-0 hover:text-red-400 rounded text-muted-foreground transition-colors"
                                title={t('daily-quests.automation.remove')}
                                onClick={() =>
                                  handleUpdateReplaceQuests(
                                    replaceQuests.filter(
                                      (key) => key !== questKey,
                                    ),
                                  )
                                }
                              >
                                <Cross2Icon className="size-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                  <p className="text-muted-foreground text-xs">
                    {t('daily-quests.automation.pin-note')}
                  </p>
                </CardContent>
              </Card>

              {/* Auto-Reroll Rules Card */}
            <Card className="w-full">
              <CardHeader
                className="py-3 px-4 cursor-pointer hover:bg-muted/30 transition-colors flex flex-row items-center justify-between"
                onClick={() => setShowSettings(!showSettings)}
              >
                <div className="flex items-center gap-2">
                  <Sliders className="size-4 text-primary" />
                  <CardTitle className="text-sm font-semibold">
                    Auto-Reroll Rules & Blacklist
                  </CardTitle>
                  <Badge variant="outline" className="text-[10px]">
                    {blacklistedIds.length} quests blacklisted
                  </Badge>
                </div>

                <Button variant="ghost" size="icon" className="size-7">
                  {showSettings ? (
                    <ChevronUp className="size-4" />
                  ) : (
                    <ChevronDown className="size-4" />
                  )}
                </Button>
              </CardHeader>

              {showSettings && (
                <CardContent className="pt-4 border-t space-y-4">
                  {/* Presets and Low V-Bucks */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b">
                    <label className="flex items-center gap-2 text-xs cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        checked={rerollLowVBucks}
                        onChange={(e) => {
                          const val = e.target.checked
                          setRerollLowVBucks(val)
                          saveConfig(blacklistedIds, val, keywordInput)
                        }}
                        className="rounded"
                      />
                      <span>Always reroll low V-Bucks quests (50 VB quests)</span>
                    </label>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={applyPresetTedious}
                      >
                        Reset to Tedious Quests Preset
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs text-muted-foreground"
                        onClick={handleClearAll}
                      >
                        Clear All
                      </Button>
                      <Button
                        size="sm"
                        className="h-7 text-xs font-semibold flex items-center gap-1.5 bg-primary"
                        onClick={() => saveConfig(blacklistedIds, rerollLowVBucks, keywordInput, true)}
                      >
                        <Save className="size-3.5" />
                        Save Rules
                      </Button>
                    </div>
                  </div>

                  {/* Custom Keyword Filters */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold">
                      Custom Keywords (comma separated)
                    </label>
                    <Input
                      placeholder="e.g. explore, play with others"
                      value={keywordInput}
                      onChange={(e) => setKeywordInput(e.target.value)}
                      onBlur={() => saveConfig(blacklistedIds, rerollLowVBucks, keywordInput)}
                      className="h-8 text-xs"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Any daily quest matching these keywords will be automatically rerolled.
                    </p>
                  </div>

                  {/* Quest Checklist */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold">
                        Select Specific Daily Quests to Auto-Reroll
                      </label>
                      <div className="relative w-48">
                        <Search className="absolute left-2 top-2 size-3 text-muted-foreground" />
                        <Input
                          placeholder="Search daily quests..."
                          value={searchQuest}
                          onChange={(e) => setSearchQuest(e.target.value)}
                          className="h-7 pl-6 text-xs"
                        />
                      </div>
                    </div>

                    <div className="max-h-56 overflow-y-auto border rounded-md p-2 divide-y text-xs">
                      {filteredQuestsList.map((questId) => {
                        const isChecked = blacklistedIds.includes(questId)
                        const questTitle =
                          t(`daily-quests.quests.${questId}`) || questId

                        return (
                          <div
                            key={questId}
                            onClick={() => toggleQuest(questId)}
                            className="flex items-center justify-between py-1.5 px-2 hover:bg-muted/50 cursor-pointer rounded transition-colors"
                          >
                            <span className="font-medium truncate mr-2">
                              {questTitle}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[10px] text-muted-foreground font-mono">
                                {questId}
                              </span>
                              {isChecked ? (
                                <CheckSquare className="size-4 text-destructive" />
                              ) : (
                                <Square className="size-4 text-muted-foreground" />
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </CardContent>
              )}
            </Card>
            </div>

            <Card className="w-full">
              <CardHeader className="border-b">
                <CardDescription>
                  {t('daily-quests.list.description')}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-6">
                {dailyQuests.length <= 0 ? (
                  <div className="text-sm text-muted-foreground">
                    {t('daily-quests.list.empty')}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {dailyQuests.map((account) => {
                      const accountData = accountList[account.accountId]
                      const displayName = accountData
                        ? parseCustomDisplayName(accountData)
                        : account.accountId

                      return (
                        <div
                          key={account.accountId}
                          className="bg-muted/10 border flex flex-col min-w-0 rounded-lg"
                        >
                          <div className="border-b flex gap-2 items-center justify-between px-3 py-2">
                            <h4 className="font-semibold text-sm truncate">
                              {displayName}
                            </h4>
                            <span className="shrink-0 text-[11px] text-muted-foreground">
                              {t('daily-quests.list.rerolls', {
                                count: account.rerolls,
                              })}
                            </span>
                          </div>

                          <div className="p-2 space-y-1">
                            {account.errorMessage ? (
                              <div className="px-1.5 py-1 text-red-400 text-xs">
                                {account.errorMessage}
                              </div>
                            ) : account.quests.length <= 0 ? (
                              <div className="px-1.5 py-1 text-muted-foreground text-xs">
                                {t('daily-quests.list.no-quests')}
                              </div>
                            ) : (
                              account.quests.map((quest) => {
                                const isRerolling =
                                  rerollingQuest?.accountId ===
                                    account.accountId &&
                                  rerollingQuest?.questId === quest.questId
                                const questKey = quest.templateId
                                  .replace(/^Quest:/i, '')
                                  .toLowerCase()
                                const reward = getQuestReward(
                                  quest.templateId,
                                  account.founder ?? false,
                                )
                                const isUnwanted =
                                  automation?.replaceQuests.includes(
                                    questKey,
                                  ) ?? false

                                return (
                                  <div
                                    key={quest.questId}
                                    className={cn(
                                      'flex gap-2.5 items-center px-1.5 py-1 rounded-md',
                                      isUnwanted && 'bg-red-500/5',
                                    )}
                                  >
                                    <p
                                      className="flex-1 font-medium min-w-0 text-xs truncate"
                                      title={quest.templateId}
                                    >
                                      {t(`daily-quests.quests.${questKey}`, {
                                        defaultValue: quest.name,
                                      })}
                                    </p>

                                    {reward && (
                                      <span className="flex gap-1 items-center shrink-0 text-[11px] text-muted-foreground">
                                        <img
                                          src={reward.imgUrl}
                                          className="size-4"
                                          alt=""
                                        />
                                        {reward.quantity}
                                      </span>
                                    )}

                                    <Button
                                      className="h-7 px-2.5 shrink-0 text-xs"
                                      size="sm"
                                      variant="secondary"
                                      disabled={
                                        rerollIsDisabled ||
                                        account.rerolls <= 0
                                      }
                                      onClick={() =>
                                        handleReroll(
                                          account.accountId,
                                          quest.questId,
                                        )
                                      }
                                    >
                                      {isRerolling ? (
                                        <UpdateIcon className="animate-spin size-3.5" />
                                      ) : (
                                        t('daily-quests.form.replace-button')
                                      )}
                                    </Button>
                                  </div>
                                )
                              })
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <GoToTop containerId="load-dailies-button" />
    </>
  )
}
