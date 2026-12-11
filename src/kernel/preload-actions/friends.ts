import type { IpcRendererEvent } from 'electron'
import type { AccountData, AccountDataList } from '../../types/accounts'
import type {
  BulkAcceptResult,
  BulkSendResult,
  FriendsActionResult,
  FriendsSummaryData,
} from '../../types/friends-management'
import type {
  EpicAddFriend,
  EpicFriend,
  FriendBlock,
  FriendIncoming,
  FriendOutgoing,
  FriendsSummary,
} from '../../types/services/friends'

import { ipcRenderer } from 'electron'
import { ElectronAPIEventKeys } from '../../config/constants/main-process'

/**
 * Custom Friends & Requests (/friends)
 */

export function getFriendsSummary(account: AccountData) {
  ipcRenderer.send(ElectronAPIEventKeys.FriendsGetSummary, account)
}

export function notificationCustomFriendsSummary(
  callback: (value: FriendsSummaryData) => Promise<void>
) {
  const customCallback = (_: IpcRendererEvent, value: FriendsSummaryData) => {
    callback(value).catch(() => {})
  }
  const rendererInstance = ipcRenderer.on(
    ElectronAPIEventKeys.FriendsGetSummaryNotification,
    customCallback
  )

  return {
    removeListener: () =>
      rendererInstance.removeListener(
        ElectronAPIEventKeys.FriendsGetSummaryNotification,
        customCallback
      ),
  }
}

export function acceptFriendRequest(account: AccountData, friendId: string) {
  ipcRenderer.send(ElectronAPIEventKeys.FriendsAcceptRequest, account, friendId)
}

export function notificationAcceptFriendRequest(
  callback: (value: FriendsActionResult) => Promise<void>
) {
  const customCallback = (_: IpcRendererEvent, value: FriendsActionResult) => {
    callback(value).catch(() => {})
  }
  const rendererInstance = ipcRenderer.on(
    ElectronAPIEventKeys.FriendsAcceptRequestNotification,
    customCallback
  )

  return {
    removeListener: () =>
      rendererInstance.removeListener(
        ElectronAPIEventKeys.FriendsAcceptRequestNotification,
        customCallback
      ),
  }
}

export function rejectFriendRequest(account: AccountData, friendId: string) {
  ipcRenderer.send(ElectronAPIEventKeys.FriendsRejectRequest, account, friendId)
}

export function notificationRejectFriendRequest(
  callback: (value: FriendsActionResult) => Promise<void>
) {
  const customCallback = (_: IpcRendererEvent, value: FriendsActionResult) => {
    callback(value).catch(() => {})
  }
  const rendererInstance = ipcRenderer.on(
    ElectronAPIEventKeys.FriendsRejectRequestNotification,
    customCallback
  )

  return {
    removeListener: () =>
      rendererInstance.removeListener(
        ElectronAPIEventKeys.FriendsRejectRequestNotification,
        customCallback
      ),
  }
}

export function sendFriendRequest(
  account: AccountData,
  displayNameOrId: string
) {
  ipcRenderer.send(
    ElectronAPIEventKeys.FriendsSendRequest,
    account,
    displayNameOrId
  )
}

export function notificationSendFriendRequest(
  callback: (value: FriendsActionResult) => Promise<void>
) {
  const customCallback = (_: IpcRendererEvent, value: FriendsActionResult) => {
    callback(value).catch(() => {})
  }
  const rendererInstance = ipcRenderer.on(
    ElectronAPIEventKeys.FriendsSendRequestNotification,
    customCallback
  )

  return {
    removeListener: () =>
      rendererInstance.removeListener(
        ElectronAPIEventKeys.FriendsSendRequestNotification,
        customCallback
      ),
  }
}

export function removeFriendRecord(account: AccountData, friendId: string) {
  ipcRenderer.send(ElectronAPIEventKeys.FriendsRemove, account, friendId)
}

export function notificationRemoveFriendRecord(
  callback: (value: FriendsActionResult) => Promise<void>
) {
  const customCallback = (_: IpcRendererEvent, value: FriendsActionResult) => {
    callback(value).catch(() => {})
  }
  const rendererInstance = ipcRenderer.on(
    ElectronAPIEventKeys.FriendsRemoveNotification,
    customCallback
  )

  return {
    removeListener: () =>
      rendererInstance.removeListener(
        ElectronAPIEventKeys.FriendsRemoveNotification,
        customCallback
      ),
  }
}

export function bulkAcceptIncoming(accounts: AccountDataList) {
  ipcRenderer.send(ElectronAPIEventKeys.FriendsBulkAccept, accounts)
}

export function notificationBulkAccept(
  callback: (value: BulkAcceptResult) => Promise<void>
) {
  const customCallback = (_: IpcRendererEvent, value: BulkAcceptResult) => {
    callback(value).catch(() => {})
  }
  const rendererInstance = ipcRenderer.on(
    ElectronAPIEventKeys.FriendsBulkAcceptNotification,
    customCallback
  )

  return {
    removeListener: () =>
      rendererInstance.removeListener(
        ElectronAPIEventKeys.FriendsBulkAcceptNotification,
        customCallback
      ),
  }
}

export function bulkSendFriendRequest(
  accounts: AccountDataList,
  displayNameOrId: string
) {
  ipcRenderer.send(
    ElectronAPIEventKeys.FriendsBulkSend,
    accounts,
    displayNameOrId
  )
}

export function notificationBulkSend(
  callback: (value: BulkSendResult) => Promise<void>
) {
  const customCallback = (_: IpcRendererEvent, value: BulkSendResult) => {
    callback(value).catch(() => {})
  }
  const rendererInstance = ipcRenderer.on(
    ElectronAPIEventKeys.FriendsBulkSendNotification,
    customCallback
  )

  return {
    removeListener: () =>
      rendererInstance.removeListener(
        ElectronAPIEventKeys.FriendsBulkSendNotification,
        customCallback
      ),
  }
}

/**
 * Upstream Friends Management (/account-management/friends-management)
 */

export function requestFriendsSummary(account: AccountData) {
  ipcRenderer.send(ElectronAPIEventKeys.GetFriendsSummary, account)
}

export function requestBlockFriends(
  account: AccountData,
  friends: Array<EpicFriend | FriendIncoming | FriendOutgoing>,
  context?: 'incoming' | 'outgoing'
) {
  ipcRenderer.send(
    ElectronAPIEventKeys.BlockFriends,
    account,
    friends,
    context
  )
}

export function requestUnblockFriends(
  account: AccountData,
  unblocklist: 'full' | Array<FriendBlock>
) {
  ipcRenderer.send(
    ElectronAPIEventKeys.UnblockFriends,
    account,
    unblocklist
  )
}

export function requestRemoveFriends(
  account: AccountData,
  friends: 'full' | Array<EpicFriend | FriendOutgoing>,
  context?: 'incoming' | 'outgoing'
) {
  ipcRenderer.send(
    ElectronAPIEventKeys.RemoveFriends,
    account,
    friends,
    context
  )
}

export function requestAddFriends(
  account: AccountData,
  friends: Array<EpicAddFriend>,
  context?: 'incoming'
) {
  ipcRenderer.send(
    ElectronAPIEventKeys.AddFriends,
    account,
    friends,
    context
  )
}

export function notificationFriendsSummary(
  callback: (
    accountId: string,
    value: FriendsSummary | null
  ) => Promise<void>
) {
  const customCallback = (
    _: IpcRendererEvent,
    accountId: string,
    value: FriendsSummary | null
  ) => {
    callback(accountId, value).catch(() => {})
  }
  const rendererInstance = ipcRenderer.on(
    ElectronAPIEventKeys.GetFriendsSummaryResponse,
    customCallback
  )

  return {
    removeListener: () =>
      rendererInstance.removeListener(
        ElectronAPIEventKeys.GetFriendsSummaryResponse,
        customCallback
      ),
  }
}

export function notificationBlockFriends(
  callback: (
    account: AccountData,
    blocklist: Array<FriendBlock>,
    context?: 'incoming' | 'outgoing'
  ) => Promise<void>
) {
  const customCallback = (
    _: IpcRendererEvent,
    account: AccountData,
    blocklist: Array<FriendBlock>,
    context?: 'incoming' | 'outgoing'
  ) => {
    callback(account, blocklist, context).catch(() => {})
  }
  const rendererInstance = ipcRenderer.on(
    ElectronAPIEventKeys.BlockFriendsResponse,
    customCallback
  )

  return {
    removeListener: () =>
      rendererInstance.removeListener(
        ElectronAPIEventKeys.BlockFriendsResponse,
        customCallback
      ),
  }
}

export function notificationUnblockFriends(
  callback: (
    account: AccountData,
    unblocklist: 'full' | Array<FriendBlock>
  ) => Promise<void>
) {
  const customCallback = (
    _: IpcRendererEvent,
    account: AccountData,
    unblocklist: 'full' | Array<FriendBlock>
  ) => {
    callback(account, unblocklist).catch(() => {})
  }
  const rendererInstance = ipcRenderer.on(
    ElectronAPIEventKeys.UnblockFriendsResponse,
    customCallback
  )

  return {
    removeListener: () =>
      rendererInstance.removeListener(
        ElectronAPIEventKeys.UnblockFriendsResponse,
        customCallback
      ),
  }
}

export function notificationAddFriends(
  callback: (
    account: AccountData,
    friends: Array<EpicFriend>,
    context?: 'incoming'
  ) => Promise<void>
) {
  const customCallback = (
    _: IpcRendererEvent,
    account: AccountData,
    friends: Array<EpicFriend>,
    context?: 'incoming'
  ) => {
    callback(account, friends, context).catch(() => {})
  }
  const rendererInstance = ipcRenderer.on(
    ElectronAPIEventKeys.AddFriendsResponse,
    customCallback
  )

  return {
    removeListener: () =>
      rendererInstance.removeListener(
        ElectronAPIEventKeys.AddFriendsResponse,
        customCallback
      ),
  }
}

export function notificationRemoveFriends(
  callback: (
    account: AccountData,
    friends: 'full' | Array<EpicFriend>,
    context?: 'incoming' | 'outgoing'
  ) => Promise<void>
) {
  const customCallback = (
    _: IpcRendererEvent,
    account: AccountData,
    friends: 'full' | Array<EpicFriend>,
    context?: 'incoming' | 'outgoing'
  ) => {
    callback(account, friends, context).catch(() => {})
  }
  const rendererInstance = ipcRenderer.on(
    ElectronAPIEventKeys.RemoveFriendsResponse,
    customCallback
  )

  return {
    removeListener: () =>
      rendererInstance.removeListener(
        ElectronAPIEventKeys.RemoveFriendsResponse,
        customCallback
      ),
  }
}
