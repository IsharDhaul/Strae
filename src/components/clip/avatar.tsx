import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { initialsOf } from '@/components/clip/words';
import { Text } from '@/components/ui/text';
import { colors } from '@/constants/colors';
import { radius, size as sizes } from '@/constants/layout';
import type { TypeName } from '@/constants/type';
import type { Person } from '@/lib/shapes';

type AvatarProps = {
  person: Person;
  size: number;
  type?: TypeName;
  /** The photo could not be loaded. Pass the person without it to show their initials */
  onPhotoError?: () => void;
  style?: StyleProp<ViewStyle>;
};

/** A person's photo, or their initials. The name is always written beside it. */
export function Avatar({ person, size, type = 'caption2', onPhotoError, style }: AvatarProps) {
  return (
    <View accessible={false} style={[styles.circle, { width: size, height: size }, style]}>
      {person.photo ? (
        <Image source={person.photo.url} style={StyleSheet.absoluteFill} onError={onPhotoError} />
      ) : (
        <Text type={type} allowFontScaling={false}>
          {initialsOf(person)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: radius.capsule,
    borderWidth: sizes.hairline,
    borderColor: colors.glassEdge,
    backgroundColor: colors.s3,
  },
});
