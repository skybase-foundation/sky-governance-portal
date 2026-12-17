/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

export enum DelegateStatusEnum {
  aligned = 'aligned',
  shadow = 'shadow'
}

export enum DelegateTypeEnum {
  ALIGNED = 'ALIGNED',
  SHADOW = 'SHADOW',
  ALL = 'ALL'
}

export enum DelegateOrderByEnum {
  SKY = 'totalDelegated',
  DELEGATORS = 'delegators',
  DATE = 'blockTimestamp',
  RANDOM = 'random'
}

export enum OrderDirectionEnum {
  ASC = 'asc',
  DESC = 'desc'
}
