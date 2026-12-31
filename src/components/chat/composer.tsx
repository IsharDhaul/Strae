// The plus and the message field at the foot of the chat. The keyboard's Send key sends, as the mock
// draws no button for it.

import { Plus } from 'phosphor-react-native/src/icons/Plus';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { composer } from '@/components/chat/sizes';
import { Shade } from '@/components/trips/photo';
import { Glass } from '@/components/ui/glass';
import { PressScale } from '@/components/ui/press-scale';
import { colors } from '@/constants/colors';
import { textStyles } from '@/constants/fonts';
import { size } from '@/constants/layout';
import { type } from '@/constants/type';

/** The database allows this many letters. */
const LONGEST_MESSAGE = 2000;

type ComposerProps = { bottomSpace: number; onSend: (text: string) => void; onAdd: () => void };

export function Composer({ bottomSpace, onSend, onAdd }: ComposerProps) {
  const [text, setText] = useState('');
  const send = () => {
    const wanted = text.trim();
    if (wanted === '') return;
    onSend(wanted);
    setText('');
  };

  return (
    <View style={[styles.bar, { paddingBottom: bottomSpace }]}>
      <View style={styles.fade}>
        <Shade from="bottom" color="bg" opacity={1} />
      </View>
      <PressScale accessibilityLabel="Add a place" hitSlop={(size.touch - composer.height) / 2} onPress={onAdd}>
        <Glass style={styles.plus}>
          <View>
            <Plus size={size.iconSmall} color={colors.ink} weight="bold" />
          </View>
        </Glass>
      </PressScale>
      <TextInput
        accessibilityLabel="Message"
        maxLength={LONGEST_MESSAGE}
        multiline
        onChangeText={setText}
        onSubmitEditing={send}
        placeholder="Message"
        placeholderTextColor={colors.ink3}
        returnKeyType="send"
        selectionColor={colors.tide}
        style={[textStyles.body, styles.field]}
        submitBehavior="submit"
        value={text}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: composer.gap,
    paddingHorizontal: composer.side,
    backgroundColor: colors.bg,
  },
  // Messages fade out as they slide under the bar.
  fade: {
    position: 'absolute',
    bottom: '100%',
    left: 0,
    right: 0,
    height: composer.above,
    pointerEvents: 'none',
  },
  plus: {
    width: composer.height,
    height: composer.height,
    alignItems: 'center',
    justifyContent: 'center',
  },
  field: {
    flex: 1,
    minHeight: composer.height,
    maxHeight: composer.height + type.body.lineHeight * (composer.mostLines - 1),
    paddingHorizontal: composer.above,
    paddingTop: (composer.height - type.body.lineHeight) / 2,
    paddingBottom: (composer.height - type.body.lineHeight) / 2,
    borderWidth: 1,
    borderColor: colors.glassEdge,
    borderRadius: composer.height / 2,
    color: colors.ink,
    // The caret is the sign of focus here, so the browser's own ring goes.
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
});
