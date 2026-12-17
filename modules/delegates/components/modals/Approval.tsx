/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { Button, Flex, Text } from 'theme-ui';
import { DelegateContractDetails } from './DelegateContractDetails';

type Props = {
  title: string;
  description: string;
  buttonLabel: string;
  onClick: () => void;
  disabled: boolean;
  // When both are set, the contract being approved is shown with its full address
  spenderName?: string;
  spenderAddress?: string;
  onBack?: () => void;
  prepareError?: Error | null;
};

export const ApprovalContent = ({
  title,
  description,
  buttonLabel,
  onClick,
  disabled,
  spenderName,
  spenderAddress,
  onBack,
  prepareError
}: Props): JSX.Element => (
  <Flex sx={{ flexDirection: 'column', textAlign: 'center' }}>
    <Text variant="microHeading">{title}</Text>
    <Text sx={{ color: 'secondaryEmphasis', mt: 3 }}>{description}</Text>
    {spenderName && spenderAddress && <DelegateContractDetails name={spenderName} address={spenderAddress} />}
    <Button onClick={onClick} disabled={disabled} sx={{ width: '100%', mt: 3 }}>
      {buttonLabel}
    </Button>
    {onBack && (
      <Button onClick={onBack} variant="textual" sx={{ color: 'secondary', fontSize: 2, mt: 1 }}>
        Back
      </Button>
    )}
    {prepareError && (
      <Text variant="smallText" sx={{ color: 'error', mt: 3 }}>
        Something went wrong preparing the transaction. Please try again or contact support if the issue
        persists.
      </Text>
    )}
  </Flex>
);
