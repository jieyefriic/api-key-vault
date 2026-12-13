package main

/*
#cgo LDFLAGS: -framework Security -framework CoreFoundation -framework Cocoa -framework UniformTypeIdentifiers
#include <Security/Security.h>
#include <string.h>
static int deviceKey(unsigned char *tag, unsigned char *key, int create) {
 CFStringRef name=CFStringCreateWithBytes(NULL,tag,32,kCFStringEncodingASCII,false);
 if (!name) return -1;
 CFMutableDictionaryRef q=CFDictionaryCreateMutable(NULL,0,&kCFTypeDictionaryKeyCallBacks,&kCFTypeDictionaryValueCallBacks);
 CFDictionarySetValue(q,kSecClass,kSecClassGenericPassword);
 CFDictionarySetValue(q,kSecAttrService,CFSTR("local.vaultdesktop.device.v1"));
 CFDictionarySetValue(q,kSecAttrAccount,name);
 CFDictionarySetValue(q,kSecAttrSynchronizable,kCFBooleanFalse);
 OSStatus status;
 if(create){
   CFDataRef value=CFDataCreate(NULL,key,32);
   CFDictionarySetValue(q,kSecValueData,value);
   status=SecItemAdd(q,NULL);
   CFRelease(value);
 }else{
   CFDictionarySetValue(q,kSecReturnData,kCFBooleanTrue);
   CFDataRef value=NULL;
   status=SecItemCopyMatching(q,(CFTypeRef*)&value);
   if(status==errSecSuccess && value && CFDataGetLength(value)==32) memcpy(key,CFDataGetBytePtr(value),32);
   else status=errSecDecode;
   if(value) CFRelease(value);
 }
 CFRelease(q);CFRelease(name);
 return status;
}
*/
import "C"
import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"unsafe"
)

type systemDevice struct{}

var noDevice = errors.New("keychain unavailable")

func (systemDevice) Protect(key []byte) ([]byte, error) {
	tag := make([]byte, 16)
	rand.Read(tag)
	ref := []byte(hex.EncodeToString(tag))
	if len(key) != 32 || C.deviceKey((*C.uchar)(unsafe.Pointer(&ref[0])), (*C.uchar)(unsafe.Pointer(&key[0])), 1) != 0 {
		return nil, noDevice
	}
	return ref, nil
}
func (systemDevice) Unprotect(ref []byte) ([]byte, error) {
	key := make([]byte, 32)
	if len(ref) != 32 || C.deviceKey((*C.uchar)(unsafe.Pointer(&ref[0])), (*C.uchar)(unsafe.Pointer(&key[0])), 0) != 0 {
		return nil, noDevice
	}
	return key, nil
}
