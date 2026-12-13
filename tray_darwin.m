#import <Cocoa/Cocoa.h>
extern void vaultMenu(int);
@interface VaultTray : NSObject
@end
@implementation VaultTray
- (void)choose:(NSMenuItem *)sender {vaultMenu((int)sender.tag);}
@end
static NSStatusItem *status;
static VaultTray *delegate;
void setupTray(void) {
 dispatch_async(dispatch_get_main_queue(), ^{
  status=[[[NSStatusBar systemStatusBar] statusItemWithLength:NSSquareStatusItemLength] retain];
  status.button.image=[NSImage imageWithSystemSymbolName:@"lock.square.stack" accessibilityDescription:@"Vault Desktop"];
  if (!status.button.image) status.button.title=@"V";
  delegate=[VaultTray new];
  NSMenu *m=[NSMenu new];
  int tag=0;
  for (NSString *title in @[@"打开 Vault Desktop",@"立即锁定",@"退出",@"快速查找"]) {
   NSMenuItem *item=[m addItemWithTitle:title action:@selector(choose:) keyEquivalent:@""];
   item.tag=tag++;item.target=delegate;
  }
  NSMenuItem *quick = [[m itemAtIndex:3] retain];
  [m removeItem:quick];[m insertItem:quick atIndex:0];[quick release];
  [m insertItem:[NSMenuItem separatorItem] atIndex:3];
  status.menu=m;
  [[NSNotificationCenter defaultCenter] addObserverForName:NSApplicationDidHideNotification object:nil queue:nil usingBlock:^(NSNotification *n){vaultMenu(1);}];
  [[[NSWorkspace sharedWorkspace] notificationCenter] addObserverForName:NSWorkspaceWillSleepNotification object:nil queue:nil usingBlock:^(NSNotification *n){vaultMenu(1);}];
 });
}
static NSInteger generation=-1;
int writeLocal(const char* value) {
 @autoreleasepool {
  NSPasteboard *p=[NSPasteboard generalPasteboard];
  [p prepareForNewContentsWithOptions:NSPasteboardContentsCurrentHostOnly];
  BOOL ok=[p setString:[NSString stringWithUTF8String:value] forType:NSPasteboardTypeString];
  [p setData:[NSData data] forType:@"org.nspasteboard.ConcealedType"];
  generation=p.changeCount;
  return ok;
 }
}
int clearLocal(void){
 @autoreleasepool {
  NSPasteboard *p=[NSPasteboard generalPasteboard];
  if(generation==p.changeCount) [p clearContents];
  generation=-1;
  return 1;
 }
}
void anchorTray(void) {
 dispatch_async(dispatch_get_main_queue(), ^{
  NSWindow *window = [NSApp mainWindow];
  if (!window || (window.styleMask & NSWindowStyleMaskFullScreen)) return;
  NSScreen *screen = status.button.window.screen ?: [NSScreen mainScreen];
  NSRect frame = screen.visibleFrame;
  CGFloat w = window.frame.size.width;
  CGFloat x = NSMidX(status.button.window.frame) - w/2;
  [window setFrameTopLeftPoint:NSMakePoint(MAX(NSMinX(frame), MIN(x,NSMaxX(frame)-w)), NSMaxY(frame)-4)];
 });
}
#import <LocalAuthentication/LocalAuthentication.h>
void updateLabels(const char *open, const char *lock, const char *quit, const char *quick) {
 @autoreleasepool {
 NSArray *labels=@[@(open),@(lock),@(quit),@(quick)];
 dispatch_async(dispatch_get_main_queue(), ^{
  for(NSMenuItem *item in status.menu.itemArray) if(!item.isSeparatorItem) item.title=labels[item.tag];
 });
 }
}
int verifyOwner(const char *reason) {
 @autoreleasepool {
  if([NSThread isMainThread])return 0;
  LAContext *context=[LAContext new];
  dispatch_semaphore_t sem=dispatch_semaphore_create(0);
  __block BOOL success=NO;
  [context evaluatePolicy:LAPolicyDeviceOwnerAuthentication localizedReason:@(reason) reply:^(BOOL ok,NSError *error){
   success=ok;
   dispatch_semaphore_signal(sem);
  }];
  dispatch_semaphore_wait(sem, DISPATCH_TIME_FOREVER);
  [context invalidate];[context release];
  dispatch_release(sem);
  return success;
 }
}
