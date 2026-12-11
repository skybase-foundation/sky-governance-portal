/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { useEffect } from 'react';
import { Alert, Button, Card, Flex, Text, Heading, Box } from 'theme-ui';
import PrimaryLayout from 'modules/app/components/layout/layouts/Primary';
import { useState } from 'react';
import { useAccount } from 'modules/app/hooks/useAccount';
import { useVotedProposals } from 'modules/executive/hooks/useVotedProposals';
import VoteModal from 'modules/executive/components/VoteModal';
import { SpellData } from 'modules/executive/types';
import { DEFAULT_NETWORK } from 'modules/web3/constants/networks';
import { SpellDetailsOverview } from 'modules/executive/components/SpellDetailsOverview';
import EtherscanLink from 'modules/web3/components/EtherscanLink';
import { useNetwork } from 'modules/app/hooks/useNetwork';
import { fetchCustomSpell } from 'modules/executive/api/fetchCustomSpell';

type Props = {
  spellAddress: string;
  spellDetails: SpellData | null | undefined;
  // Title of the published executive proposal this address belongs to, if any
  publishedTitle: string | null;
  publishedListChecked: boolean;
};

export default function CustomSpellAddress({
  spellAddress,
  spellDetails,
  publishedTitle,
  publishedListChecked
}: Props): JSX.Element {
  const [voting, setVoting] = useState(false);
  const network = useNetwork();
  const { account, votingAccount } = useAccount();

  const { data: votedProposals, mutate: mutateVotedProposals } = useVotedProposals();

  // revalidate votedProposals if connected address changes
  useEffect(() => {
    mutateVotedProposals();
  }, [votingAccount]);

  const hasVotedFor =
    votedProposals &&
    !!votedProposals.find(proposalAddress => proposalAddress.toLowerCase() === spellAddress?.toLowerCase());

  // The published list is read for the default network. On any other network the vote goes to
  // a different chief, so that list says nothing about the address.
  const publishedCheckAvailable = publishedListChecked && network === DEFAULT_NETWORK.network;
  const confirmedTitle = publishedCheckAvailable ? publishedTitle : null;

  const handleVote = () => {
    setVoting(true);
  };

  return (
    <PrimaryLayout sx={{ maxWidth: [null, null, null, 'page', 'dashboard'] }}>
      <Heading>Custom Spell Voting</Heading>
      <Text as="p" sx={{ mt: 3, color: 'text' }}>
        This page can be used to vote on custom executive spells by manually entering the spell address.
        Fetching spell details for a custom executive spell might return some empty values in case they are
        not available, but it would still be possible to vote on the spell. Be cautious of malicious spells
        and only use this page in case of emergencies!
      </Text>
      <Heading sx={{ mt: 4, mb: 3 }}>Spell address</Heading>
      <Card>
        {spellAddress && (
          <Box sx={{ fontSize: [1, 4], mb: 3 }}>
            <EtherscanLink showAddress showFullAddress type="address" hash={spellAddress} network={network} />
          </Box>
        )}
        {confirmedTitle ? (
          <Text as="p" data-testid="custom-spell-published" sx={{ mb: 3 }}>
            Published executive proposal: <strong>{confirmedTitle}</strong>
          </Text>
        ) : (
          <Alert variant="warning" data-testid="custom-spell-unpublished" sx={{ mb: 3 }}>
            {publishedCheckAvailable
              ? 'This address is not among the latest published executive proposals.'
              : 'This address could not be checked against the published executive proposals.'}{' '}
            Check every character of the address above against a source you trust before voting.
          </Alert>
        )}
        <Flex sx={{ alignItems: 'center' }}>
          <Button disabled={!spellAddress || !account} onClick={handleVote} sx={{ mr: 3 }}>
            Vote for this address
          </Button>
        </Flex>
      </Card>
      {spellDetails !== undefined && (
        <>
          <Heading sx={{ mt: 4, mb: 3 }}>Spell details</Heading>
          <Card>
            <Flex sx={{ flexDirection: 'column' }}>
              {spellDetails === null && (
                <Flex sx={{ mt: 3 }}>
                  <Text>No spell details found</Text>
                </Flex>
              )}

              {!!spellDetails && <SpellDetailsOverview spellDetails={spellDetails} />}
            </Flex>
          </Card>
        </>
      )}
      {hasVotedFor && (
        <>
          <Heading sx={{ mt: 4, mb: 3 }}>Your Vote</Heading>
          <Card>
            <Flex sx={{ mt: 3 }}>
              <Text>You are currently supporting this executive spell address</Text>
            </Flex>
          </Card>
        </>
      )}
      {voting && spellAddress && (
        <VoteModal
          address={spellAddress}
          title={confirmedTitle || undefined}
          close={() => setVoting(false)}
        />
      )}
    </PrimaryLayout>
  );
}

export async function getServerSideProps({ params }) {
  const customSpell = await fetchCustomSpell((params || {})['address'], DEFAULT_NETWORK.network);

  if (!customSpell) {
    return { notFound: true };
  }

  return { props: customSpell };
}
