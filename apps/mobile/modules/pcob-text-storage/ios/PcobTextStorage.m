#import <UIKit/UIKit.h>
#import <objc/runtime.h>

/**
 * React Native 0.88 measures text on the JavaScript thread while it holds the lock of its text
 * cache. Filling an `NSTextStorage` posts notifications, and iOS 27 has an observer that takes them
 * on the main queue, so the JavaScript thread waits for the main thread. When the main thread is
 * laying out text at that moment it waits for the same lock, and the app freezes for good.
 * https://github.com/react/react-native/issues/59613
 *
 * Off the main thread, a storage without a delegate now updates its layout managers and posts
 * nothing, as React Native's own text storage does from 0.90. Remove this module with that upgrade.
 */
@interface NSTextStorage (PcobTextStorage)
@end

@implementation NSTextStorage (PcobTextStorage)

+ (void)load
{
  method_exchangeImplementations(
      class_getInstanceMethod(self, @selector(processEditing)),
      class_getInstanceMethod(self, @selector(pcob_processEditing)));
}

- (void)pcob_processEditing
{
  if (NSThread.isMainThread || self.delegate != nil) {
    // The exchange above makes this the system's `processEditing`.
    [self pcob_processEditing];
    return;
  }

  NSRange editedRange = self.editedRange;
  // Lets iOS pick the fonts for emoji and non-Latin text; without it they are not drawn.
  [self invalidateAttributesInRange:editedRange];

  for (NSLayoutManager *layoutManager in self.layoutManagers) {
    [layoutManager processEditingForTextStorage:self
                                         edited:self.editedMask
                                          range:editedRange
                                 changeInLength:self.changeInLength
                               invalidatedRange:self.editedRange];
  }
}

@end
