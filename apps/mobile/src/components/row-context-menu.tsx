import { ContextMenu, Host, RNHostView } from "@expo/ui/swift-ui";
import { useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";

/**
 * A long-press menu and preview around one React Native row. Each row gets its own `Host`: inside
 * a SwiftUI `List`, a hosted row can come up blank when rows are added or removed.
 */
export const RowContextMenu = ({
  children,
  items,
  preview,
}: {
  children: ReactNode;
  /** SwiftUI menu items. */
  items: ReactNode;
  /** SwiftUI content; the row itself when left out. */
  preview?: ReactNode;
}) => {
  // The hosted row sizes to its content, so it gets the list's width explicitly.
  const [width, setWidth] = useState<number | undefined>();
  return (
    <View
      onLayout={(event) => {
        setWidth(event.nativeEvent.layout.width);
      }}
    >
      {width === undefined ? null : (
        <Host matchContents>
          <ContextMenu>
            <ContextMenu.Trigger>
              <RNHostView matchContents>
                <View style={{ width }}>{children}</View>
              </RNHostView>
            </ContextMenu.Trigger>
            <ContextMenu.Items>{items}</ContextMenu.Items>
            {preview === undefined ? null : (
              <ContextMenu.Preview>{preview}</ContextMenu.Preview>
            )}
          </ContextMenu>
        </Host>
      )}
    </View>
  );
};
