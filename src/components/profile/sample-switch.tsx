import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { space } from '@/constants/layout';

/**
 * Says the data is made up, and switches between its states. Only ever in a development build.
 * `mine` goes back to the person's own.
 */
export function SampleSwitch({ names, current }: { names: readonly string[]; current: string }) {
  return (
    <View style={styles.sample}>
      <Text type="footnote" color="tide">
        Sample, not yours
      </Text>
      <View style={styles.buttons}>
        {names.map((name) => (
          <Button
            key={name}
            label={name.replace('-', ' ')}
            kind="secondary"
            size="small"
            disabled={name === current}
            onPress={() => router.setParams({ sample: name })}
          />
        ))}
        <Button label="mine" kind="secondary" size="small" onPress={() => router.setParams({ sample: undefined })} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sample: {
    alignItems: 'center',
    gap: space.s8,
    marginTop: space.s32,
    paddingHorizontal: space.s20,
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.s8,
  },
});
