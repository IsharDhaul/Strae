// The four ways in (mock 1.2). Apple and Google finish here; phone and email go on to a code. Someone
// coming back gets the same four, because they have to use the way they joined with.

import * as Apple from 'expo-apple-authentication';
import { router } from 'expo-router';
import { EnvelopeSimple } from 'phosphor-react-native/src/icons/EnvelopeSimple';
import { GoogleLogo } from 'phosphor-react-native/src/icons/GoogleLogo';
import { Phone } from 'phosphor-react-native/src/icons/Phone';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { PressScale } from '@/components/ui/press-scale';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, size, space } from '@/constants/layout';
import { signInWithApple, signInWithGoogle } from '@/lib/data/account';
import type { CodeAddress } from '@/lib/shapes';

import { useDraft } from './draft';
import { textInset } from './sizes';
import { TermsLine } from './terms-line';
import { useSignedIn } from './use-sign-in';
import { problemWith, reasonOf } from './words';

type SignUpSheetProps = {
  visible: boolean;
  /** True for "I have an account". The ways in are the same; only the title differs */
  isBack?: boolean;
  onClose: () => void;
  /** They went on to type a phone number or an email */
  onGoToCode: () => void;
};

export function SignUpSheet({ visible, isBack = false, onClose, onGoToCode }: SignUpSheetProps) {
  const { change } = useDraft();
  const signedIn = useSignedIn();
  const [working, setWorking] = useState<'Apple' | 'Google' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const close = () => {
    setProblem(null);
    onClose();
  };

  const goToCode = (kind: CodeAddress['kind']) => {
    change({ sawTerms: true });
    close();
    onGoToCode();
    router.push(kind === 'phone' ? '/phone' : '/email');
  };

  const tryProvider = async (provider: 'Apple' | 'Google') => {
    if (working) return;
    setWorking(provider);
    setProblem(null);
    change({ sawTerms: true });
    try {
      const answer = provider === 'Apple' ? await askApple() : await askGoogle();
      if (answer) {
        close();
        signedIn(answer.result, { name: answer.name });
      }
    } catch (error) {
      setProblem(
        reasonOf(error) === 'not-allowed'
          ? `${provider} sign-in isn’t on yet. Use another way in.`
          : problemWith(error, `${provider} sign-in didn’t finish. Try again, or use another way in.`),
      );
    }
    setWorking(null);
  };

  return (
    <Sheet visible={visible} onClose={close} title={isBack ? 'Sign in' : 'Create your account'}>
      <View style={styles.ways}>
        {/* Apple's own button, so it follows Apple's rules. It exists only on Apple devices. */}
        {Platform.OS === 'ios' && (
          <Apple.AppleAuthenticationButton
            buttonType={Apple.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={Apple.AppleAuthenticationButtonStyle.WHITE}
            cornerRadius={size.button.large / 2}
            onPress={() => tryProvider('Apple')}
            style={styles.apple}
          />
        )}
        <Way
          label="Continue with Google"
          icon={<GoogleLogo size={size.iconSmall} color={colors.ink} weight="bold" />}
          working={working === 'Google'}
          onPress={() => tryProvider('Google')}
        />
        <Way
          label="Use phone number"
          icon={<Phone size={size.iconSmall} color={colors.ink} />}
          onPress={() => goToCode('phone')}
        />
        <Way
          label="Use email"
          icon={<EnvelopeSimple size={size.iconSmall} color={colors.ink} />}
          onPress={() => goToCode('email')}
        />
      </View>
      <View style={styles.words}>
        {problem !== null && (
          <Text type="subhead" color="red" accessibilityRole="alert">
            {problem}
          </Text>
        )}
        <TermsLine before="No password. Phone and email get a six-digit code. " />
      </View>
    </Sheet>
  );
}

/** Null when they closed Apple's sheet. */
async function askApple() {
  let credential: Apple.AppleAuthenticationCredential;
  try {
    credential = await Apple.signInAsync({
      requestedScopes: [Apple.AppleAuthenticationScope.FULL_NAME, Apple.AppleAuthenticationScope.EMAIL],
    });
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ERR_REQUEST_CANCELED') return null;
    throw error;
  }
  if (!credential.identityToken) throw new Error('Apple sent no identity token');
  // Apple gives the name once, to the app and not to the server.
  const name = credential.fullName ? Apple.formatFullName(credential.fullName) : undefined;
  return { result: await signInWithApple(credential.identityToken), name };
}

/** Null when they closed Google's page. */
async function askGoogle() {
  const result = await signInWithGoogle();
  return result && { result, name: undefined };
}

type WayProps = { label: string; icon: ReactNode; onPress: () => void; working?: boolean };

function Way({ label, icon, onPress, working = false }: WayProps) {
  return (
    <PressScale accessibilityLabel={label} aria-busy={working} disabled={working} onPress={onPress} style={styles.way}>
      {working ? (
        <ActivityIndicator color={colors.ink} />
      ) : (
        <>
          {icon}
          <Text type="headline">{label}</Text>
        </>
      )}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  ways: {
    gap: size.stackGap,
  },
  apple: {
    height: size.button.large,
  },
  way: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s8,
    minHeight: size.button.large,
    borderRadius: radius.capsule,
    // The usual s2 disappears against a sheet.
    backgroundColor: colors.plate,
  },
  words: {
    gap: space.s8,
    marginTop: space.s16,
    paddingHorizontal: textInset,
  },
});
