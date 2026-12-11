import type { AccountData, AccountDataList } from '../../types/accounts'
import type {
  BulkAcceptResult,
  BulkSendResult,
  FriendsActionResult,
  FriendsSummaryData,
  FriendUser,
} from '../../types/friends-management'
import type {
  EpicFriend,
  FriendBlock,
  FriendIncoming,
  FriendOutgoing,
  FriendsSummary,
} from '../../types/services/friends'

import split from 'just-split'

import { ElectronAPIEventKeys } from '../../config/constants/main-process'
import { MainWindow } from '../startup/windows/main'
import { Authentication } from './authentication'
import { LookupManager } from './lookup'

import {
  addFriend,
  getFriendsSummary,
  getFriendsSummaryNoConversations,
  removeFriend,
} from '../../services/endpoints/friends'
import {
  findUsersByAccountIds,
  queryAccountsByIds,
} from '../../services/endpoints/lookup'

import { getRawDateWithTZ } from '../../lib/dates'
import { localeCompareForSorting } from '../../lib/utils'

export class FriendsCore {
  static async getSummary(account: AccountData) {
    try {
      const accessToken = await Authentication.verifyAccessToken(account)

      if (!accessToken) {
        MainWindow.instance.webContents.send(
          ElectronAPIEventKeys.FriendsGetSummaryNotification,
          {
            accountId: account.accountId,
            displayName: account.displayName,
            friends: [],
            incoming: [],
            outgoing: [],
            blocklist: [],
          } as FriendsSummaryData
        )
        return
      }

      const summaryResponse = await getFriendsSummaryNoConversations({
        accessToken,
        accountId: account.accountId,
      })

      const raw = summaryResponse.data

      // Collect all account IDs that need display names
      const allIds = Array.from(
        new Set([
          ...raw.friends.map((item) => item.accountId),
          ...raw.incoming.map((item) => item.accountId),
          ...raw.outgoing.map((item) => item.accountId),
          ...raw.blocklist.map((item) => item.accountId),
        ])
      )

      const namesMap = new Map<string, string>()

      // Batch query account IDs in groups of 100
      const chunkSize = 100
      for (let i = 0; i < allIds.length; i += chunkSize) {
        const chunk = allIds.slice(i, i + chunkSize)
        try {
          const lookupResponse = await findUsersByAccountIds({
            accessToken,
            accountIds: chunk,
          })
          if (Array.isArray(lookupResponse.data)) {
            for (const user of lookupResponse.data) {
              if (user.id && user.displayName) {
                namesMap.set(user.id, user.displayName)
              }
            }
          }
        } catch {
          // Continue if any chunk lookup fails
        }
      }

      const mapItems = (
        items: Array<{ accountId: string; status: string; created: string; favorite?: boolean }>
      ): Array<FriendUser> =>
        items.map((item) => ({
          accountId: item.accountId,
          displayName: namesMap.get(item.accountId) || item.accountId,
          status: item.status,
          created: item.created,
          favorite: item.favorite,
        }))

      const result: FriendsSummaryData = {
        accountId: account.accountId,
        displayName: account.displayName,
        friends: mapItems(raw.friends),
        incoming: mapItems(raw.incoming),
        outgoing: mapItems(raw.outgoing),
        blocklist: mapItems(raw.blocklist),
      }

      MainWindow.instance.webContents.send(
        ElectronAPIEventKeys.FriendsGetSummaryNotification,
        result
      )
    } catch {
      MainWindow.instance.webContents.send(
        ElectronAPIEventKeys.FriendsGetSummaryNotification,
        {
          accountId: account.accountId,
          displayName: account.displayName,
          friends: [],
          incoming: [],
          outgoing: [],
          blocklist: [],
        } as FriendsSummaryData
      )
    }
  }

  static async acceptRequest(account: AccountData, friendId: string) {
    try {
      const accessToken = await Authentication.verifyAccessToken(account)
      if (!accessToken) {
        MainWindow.instance.webContents.send(
          ElectronAPIEventKeys.FriendsAcceptRequestNotification,
          {
            success: false,
            accountId: account.accountId,
            friendId,
            errorMessage: 'Authentication failed',
          } as FriendsActionResult
        )
        return
      }

      await addFriend({
        accessToken,
        accountId: account.accountId,
        friendId,
      })

      MainWindow.instance.webContents.send(
        ElectronAPIEventKeys.FriendsAcceptRequestNotification,
        {
          success: true,
          accountId: account.accountId,
          friendId,
          errorMessage: null,
        } as FriendsActionResult
      )
    } catch (error: any) {
      MainWindow.instance.webContents.send(
        ElectronAPIEventKeys.FriendsAcceptRequestNotification,
        {
          success: false,
          accountId: account.accountId,
          friendId,
          errorMessage: error?.response?.data?.errorMessage || error?.message,
        } as FriendsActionResult
      )
    }
  }

  static async rejectRequest(account: AccountData, friendId: string) {
    try {
      const accessToken = await Authentication.verifyAccessToken(account)
      if (!accessToken) {
        MainWindow.instance.webContents.send(
          ElectronAPIEventKeys.FriendsRejectRequestNotification,
          {
            success: false,
            accountId: account.accountId,
            friendId,
            errorMessage: 'Authentication failed',
          } as FriendsActionResult
        )
        return
      }

      await removeFriend({
        accessToken,
        accountId: account.accountId,
        friendId,
      })

      MainWindow.instance.webContents.send(
        ElectronAPIEventKeys.FriendsRejectRequestNotification,
        {
          success: true,
          accountId: account.accountId,
          friendId,
          errorMessage: null,
        } as FriendsActionResult
      )
    } catch (error: any) {
      MainWindow.instance.webContents.send(
        ElectronAPIEventKeys.FriendsRejectRequestNotification,
        {
          success: false,
          accountId: account.accountId,
          friendId,
          errorMessage: error?.response?.data?.errorMessage || error?.message,
        } as FriendsActionResult
      )
    }
  }

  static async sendRequest(account: AccountData, displayNameOrId: string) {
    try {
      const lookupResult = await LookupManager.searchUserByDisplayName({
        account,
        displayName: displayNameOrId.trim(),
      })

      if (!lookupResult.success || !lookupResult.data) {
        MainWindow.instance.webContents.send(
          ElectronAPIEventKeys.FriendsSendRequestNotification,
          {
            success: false,
            accountId: account.accountId,
            displayName: displayNameOrId,
            errorMessage: 'User not found in Epic Games directory',
          } as FriendsActionResult
        )
        return
      }

      const targetId = lookupResult.data.id
      const targetDisplayName = lookupResult.data.displayName

      const accessToken = await Authentication.verifyAccessToken(account)
      if (!accessToken) {
        MainWindow.instance.webContents.send(
          ElectronAPIEventKeys.FriendsSendRequestNotification,
          {
            success: false,
            accountId: account.accountId,
            displayName: targetDisplayName,
            errorMessage: 'Authentication failed',
          } as FriendsActionResult
        )
        return
      }

      await addFriend({
        accessToken,
        accountId: account.accountId,
        friendId: targetId,
      })

      MainWindow.instance.webContents.send(
        ElectronAPIEventKeys.FriendsSendRequestNotification,
        {
          success: true,
          accountId: account.accountId,
          friendId: targetId,
          displayName: targetDisplayName,
          errorMessage: null,
        } as FriendsActionResult
      )
    } catch (error: any) {
      MainWindow.instance.webContents.send(
        ElectronAPIEventKeys.FriendsSendRequestNotification,
        {
          success: false,
          accountId: account.accountId,
          displayName: displayNameOrId,
          errorMessage: error?.response?.data?.errorMessage || error?.message,
        } as FriendsActionResult
      )
    }
  }

  static async removeFriend(account: AccountData, friendId: string) {
    try {
      const accessToken = await Authentication.verifyAccessToken(account)
      if (!accessToken) {
        MainWindow.instance.webContents.send(
          ElectronAPIEventKeys.FriendsRemoveNotification,
          {
            success: false,
            accountId: account.accountId,
            friendId,
            errorMessage: 'Authentication failed',
          } as FriendsActionResult
        )
        return
      }

      await removeFriend({
        accessToken,
        accountId: account.accountId,
        friendId,
      })

      MainWindow.instance.webContents.send(
        ElectronAPIEventKeys.FriendsRemoveNotification,
        {
          success: true,
          accountId: account.accountId,
          friendId,
          errorMessage: null,
        } as FriendsActionResult
      )
    } catch (error: any) {
      MainWindow.instance.webContents.send(
        ElectronAPIEventKeys.FriendsRemoveNotification,
        {
          success: false,
          accountId: account.accountId,
          friendId,
          errorMessage: error?.response?.data?.errorMessage || error?.message,
        } as FriendsActionResult
      )
    }
  }

  static async bulkAccept(accounts: AccountDataList) {
    let totalAccepted = 0
    const results: BulkAcceptResult['results'] = []

    for (const account of accounts) {
      try {
        const accessToken = await Authentication.verifyAccessToken(account)
        if (!accessToken) continue

        const summary = await getFriendsSummaryNoConversations({
          accessToken,
          accountId: account.accountId,
        })

        let count = 0
        for (const req of summary.data.incoming) {
          try {
            await addFriend({
              accessToken,
              accountId: account.accountId,
              friendId: req.accountId,
            })
            count++
            totalAccepted++
          } catch {
            // Continue with others
          }
        }

        results.push({
          accountId: account.accountId,
          displayName: account.displayName,
          acceptedCount: count,
        })
      } catch {
        results.push({
          accountId: account.accountId,
          displayName: account.displayName,
          acceptedCount: 0,
        })
      }
    }

    MainWindow.instance.webContents.send(
      ElectronAPIEventKeys.FriendsBulkAcceptNotification,
      {
        success: true,
        totalAccepted,
        results,
      } as BulkAcceptResult
    )
  }

  static async bulkSend(accounts: AccountDataList, displayNameOrId: string) {
    if (accounts.length === 0) return

    // Lookup user using first account
    const lookupResult = await LookupManager.searchUserByDisplayName({
      account: accounts[0],
      displayName: displayNameOrId.trim(),
    })

    if (!lookupResult.success || !lookupResult.data) {
      MainWindow.instance.webContents.send(
        ElectronAPIEventKeys.FriendsBulkSendNotification,
        {
          success: false,
          targetDisplayName: displayNameOrId,
          targetAccountId: '',
          results: [],
        } as BulkSendResult
      )
      return
    }

    const targetId = lookupResult.data.id
    const targetDisplayName = lookupResult.data.displayName
    const results: BulkSendResult['results'] = []

    for (const account of accounts) {
      try {
        const accessToken = await Authentication.verifyAccessToken(account)
        if (!accessToken) {
          results.push({
            accountId: account.accountId,
            displayName: account.displayName,
            success: false,
            errorMessage: 'Auth failed',
          })
          continue
        }

        await addFriend({
          accessToken,
          accountId: account.accountId,
          friendId: targetId,
        })

        results.push({
          accountId: account.accountId,
          displayName: account.displayName,
          success: true,
          errorMessage: null,
        })
      } catch (error: any) {
        results.push({
          accountId: account.accountId,
          displayName: account.displayName,
          success: false,
          errorMessage: error?.response?.data?.errorMessage || error?.message,
        })
      }
    }

    MainWindow.instance.webContents.send(
      ElectronAPIEventKeys.FriendsBulkSendNotification,
      {
        success: true,
        targetDisplayName,
        targetAccountId: targetId,
        results,
      } as BulkSendResult
    )
  }
}

export class FriendsManagement {
  static async getSummary(account: AccountData) {
    const notificationKey = ElectronAPIEventKeys.GetFriendsSummaryResponse

    try {
      const accessToken = await Authentication.verifyAccessToken(account)

      if (!accessToken) {
        MainWindow.instance.webContents.send(
          notificationKey,
          account.accountId,
          null
        )

        return
      }

      const response = await getFriendsSummary({
        accessToken,
        accountId: account.accountId,
      })

      const friends = toObject(response.data.friends, 'accountId')
      const incoming = toObject(response.data.incoming, 'accountId')
      const outgoing = toObject(response.data.outgoing, 'accountId')
      const blocklist = toObject(response.data.blocklist, 'accountId')

      await Promise.allSettled([
        queryIds(
          Object.keys(friends),
          accessToken,
          (accountId, displayName) => {
            if (friends[accountId] !== undefined) {
              friends[accountId].displayName = displayName
            }
          }
        ),
        queryIds(
          Object.keys(incoming),
          accessToken,
          (accountId, displayName) => {
            if (incoming[accountId] !== undefined) {
              incoming[accountId].displayName = displayName
            }
          }
        ),
        queryIds(
          Object.keys(outgoing),
          accessToken,
          (accountId, displayName) => {
            if (outgoing[accountId] !== undefined) {
              outgoing[accountId].displayName = displayName
            }
          }
        ),
        queryIds(
          Object.keys(blocklist),
          accessToken,
          (accountId, displayName) => {
            if (blocklist[accountId] !== undefined) {
              blocklist[accountId].displayName = displayName
            }
          }
        ),
      ])

      const results: FriendsSummary = {
        blocklist: sortValues(Object.values(blocklist)),
        friends: sortValues(Object.values(friends)),
        incoming: sortValues(Object.values(incoming)),
        outgoing: sortValues(Object.values(outgoing)),
        suggested: [],
        limitsReached: response.data.limitsReached ?? null,
        settings: response.data.settings ?? null,
      }

      MainWindow.instance.webContents.send(
        notificationKey,
        account.accountId,
        results
      )

      return

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (error) {
      //
    }

    MainWindow.instance.webContents.send(
      notificationKey,
      account.accountId,
      null
    )
  }

  static async blockFriends(
    account: AccountData,
    blocklist: Array<EpicFriend | FriendIncoming | FriendOutgoing>,
    origin?: 'incoming' | 'outgoing'
  ) {
    const notificationKey = ElectronAPIEventKeys.BlockFriendsResponse

    FriendsManagement.checkAccessToken(
      account,
      notificationKey,
      async () => {
        MainWindow.instance.webContents.send(
          notificationKey,
          account,
          blocklist.map((friend) => {
            return {
              accountId: friend.accountId,
              created: getRawDateWithTZ().toISOString(),
              displayName: friend.displayName,
            } as FriendBlock
          }),
          origin
        )
      }
    )
  }

  static async unblock(
    account: AccountData,
    unblocklist: 'full' | Array<FriendBlock>
  ) {
    const notificationKey = ElectronAPIEventKeys.UnblockFriendsResponse

    FriendsManagement.checkAccessToken(
      account,
      notificationKey,
      async () => {
        MainWindow.instance.webContents.send(
          notificationKey,
          account,
          unblocklist
        )
      }
    )
  }

  static async addFriends(
    account: AccountData,
    friends: Array<EpicFriend>,
    context?: 'incoming'
  ) {
    const notificationKey = ElectronAPIEventKeys.AddFriendsResponse

    FriendsManagement.checkAccessToken(
      account,
      notificationKey,
      async () => {
        MainWindow.instance.webContents.send(
          notificationKey,
          account,
          friends,
          context
        )
      }
    )
  }

  static async removeFriends(
    account: AccountData,
    friends: 'full' | Array<EpicFriend>,
    context?: 'incoming' | 'outgoing'
  ) {
    const notificationKey = ElectronAPIEventKeys.RemoveFriendsResponse

    FriendsManagement.checkAccessToken(
      account,
      notificationKey,
      async () => {
        MainWindow.instance.webContents.send(
          notificationKey,
          account,
          friends,
          context
        )
      }
    )
  }

  private static async checkAccessToken(
    account: AccountData,
    notificationKey: ElectronAPIEventKeys,
    callback: (accessToken: string) => Promise<void>
  ) {
    try {
      const accessToken = await Authentication.verifyAccessToken(account)

      if (!accessToken) {
        MainWindow.instance.webContents.send(notificationKey, account, [])

        return
      }

      await callback(accessToken)

      return
    } catch {
      //
    }

    MainWindow.instance.webContents.send(notificationKey, account, [])

    return
  }
}

const toObject = <Data extends Record<string, unknown>>(
  data: Array<Data>,
  key: keyof Data
) =>
  data.reduce(
    (accumulator, current) => {
      if (
        typeof current[key] === 'string' &&
        current[key].trim().length > 0
      ) {
        accumulator[current[key]] = {
          ...current,
          displayName: current[key],
        }
      }

      return accumulator
    },
    {} as Record<string, Data>
  )

const queryIds = async (
  ids: Array<string>,
  accessToken: string,
  callback: (accoundId: string, displayName: string) => void
) => {
  const queryFriends = await Promise.allSettled(
    split(ids, 100).map((ids) =>
      queryAccountsByIds({
        accessToken,
        ids,
      })
    )
  )

  queryFriends.map((response) => {
    if (response.status === 'fulfilled') {
      response.value.data.forEach((item) => {
        const displayName =
          item.displayName ??
          item.externalAuths?.xbl?.externalDisplayName ??
          item.externalAuths?.psn?.externalDisplayName ??
          item.id

        callback?.(item.id, displayName)
      })
    }
  })
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sortValues = <Data>(data: Array<Record<string, any>>): Data =>
  data.toSorted((itemA, itemB) =>
    localeCompareForSorting(itemA.displayName!, itemB.displayName!)
  ) as Data
