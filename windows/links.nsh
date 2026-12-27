; Usage in rollback or uninstall, after Unicode true:
; !include "links.nsh"
; !insertmacro RemoveOwnedLink "path.lnk" "$INSTDIR\Uninstall.exe"
; !insertmacro RemoveOwnedLinkWithArgs "path.lnk" "$INSTDIR\runtime\pythonw.exe" '-I -B -X utf8 "$INSTDIR\launch.pyw"'
!ifndef STARVEIL_LINKS_NSH
!define STARVEIL_LINKS_NSH
!include LogicLib.nsh
!include Util.nsh
!include Win\COM.nsh

; IPersistStream::Load takes one IStream pointer. The generic declaration
; in NSIS 3.13 includes an extra parameter, so declare its exact ABI here.
${NSISCOMIFACEDECL}StarveilPersistStream Load 5 (p)i

!macro RemoveOwnedLink LINK TARGET
  !insertmacro RemoveOwnedLinkWithArgs "${LINK}" "${TARGET}" ""
!macroend

!macro RemoveOwnedLinkWithArgs LINK TARGET ARGS
  Push "${LINK}"
  Push "${TARGET}"
  Push `${ARGS}`
  ${CallArtificialFunction} StarveilCheckLink
!macroend

; The shell tolerates truncated ExtraData. Check the lengths first so a partial
; file cannot pass just because the target and arguments are still readable.
; MS-SHLLINK sections 2.1-2.5. Only accept Unicode links with local LinkInfo.
; $6 points to $4 bytes. On any ambiguity, leave $8 (the stream pointer) null.
!macro StarveilOpenLocalLink
  System::Call '*$6(i.r5)'
  StrCmp $5 76 0 svFree
  IntPtrOp $R0 $6 + 20
  System::Call '*$R0(i.r9)'
  IntOp $5 $9 & 0x82 ; HasLinkInfo | IsUnicode
  StrCmp $5 130 0 svFree
  StrCpy $R0 76 ; next block offset
  StrCpy $R1 1  ; LinkFlags bit in file order
  ${Do}
    IntOp $R2 $4 - $R0
    IntCmp $R2 4 0 svFree 0
    IntPtrOp $R3 $6 + $R0
    System::Call '*$R3(i.r5)'
    ${If} $R1 = 128
      ; ExtraData blocks include their own size and end in a zero DWORD.
      ${If} $5 = 0
        StrCmp $R2 4 0 svFree
        ${ExitDo}
      ${EndIf}
      IntCmp $5 8 0 svFree 0
    ${Else}
      ${IfNot} $9 & $R1
        IntOp $R1 $R1 << 1
        ${Continue}
      ${EndIf}
      ${If} $R1 = 2
        ; LinkInfoFlags at byte 8 must specify a local volume, never a network path.
        IntCmp $R2 28 0 svFree 0
        IntCmp $5 28 0 svFree 0
        IntPtrOp $R3 $R3 + 8
        System::Call '*$R3(i.r7)'
        StrCmp $7 1 0 svFree
      ${Else}
        ; IDListSize counts bytes. StringData counts UTF-16 code units.
        IntOp $5 $5 & 0xffff
        ${If} $R1 <> 1
          IntOp $5 $5 * 2
        ${EndIf}
        IntOp $5 $5 + 2
      ${EndIf}
      IntOp $R1 $R1 << 1
    ${EndIf}
    IntCmp $5 $R2 svFree 0 svFree
    IntOp $R0 $R0 + $5
  ${Loop}
  System::Call 'shlwapi::SHCreateMemStream(p r6,i r4)p.r8'
!macroend

!macro StarveilCheckLink
  System::Store S
  Pop $2 ; expected arguments
  Pop $1 ; expected executable
  Pop $0 ; shortcut
  StrCpy $3 $0 4 -4
  StrCmp $3 ".lnk" 0 svDone
  StrCpy $3 $0 2 1
  StrCmp $3 ":\" 0 svDone
  StrCpy $3 $1 2 1
  StrCmp $3 ":\" 0 svDone
  ; Leave ambiguous, potentially truncated strings untouched.
  StrLen $3 $1
  IntCmp $3 259 svDone 0 svDone
  StrLen $3 $2
  IntOp $4 ${NSIS_MAX_STRLEN} - 1
  IntCmp $3 $4 svDone 0 svDone

  ; Lock the shortcut against writes and replacement until the decision.
  ; OPEN_EXISTING, FILE_FLAG_OPEN_REPARSE_POINT. Never follow a symlink.
  System::Call 'kernel32::CreateFileW(w r0,i 0x80010000,i 1,p 0,i 3,i 0x00200000,p 0)p.r3'
  ${If} $3 P= -1
    Goto svDone
  ${EndIf}
  System::Call 'kernel32::GetFileInformationByHandleEx(p r3,i 9,*l .r4,i 8)i.r5'
  StrCmp $5 1 0 svClose
  IntOp $4 $4 & 0x410 ; FILE_ATTRIBUTE_DIRECTORY | FILE_ATTRIBUTE_REPARSE_POINT
  StrCmp $4 0 0 svClose

  ; Read at most 1 MiB from the same locked file. The in-memory stream has
  ; no pathname from which the shell could resolve a relative shortcut.
  System::Call 'kernel32::GetFileSizeEx(p r3,*l .r4)i.r5'
  StrCmp $5 1 0 svClose
  ${If} $4 L< 76
  ${OrIf} $4 L> 1048576
    Goto svClose
  ${EndIf}
  System::Alloc $4
  Pop $6
  StrCmp $6 0 svClose
  System::Call 'kernel32::ReadFile(p r3,p r6,i r4,*i .r7,p 0)i.r5'
  StrCpy $8 0
  ${If} $5 = 1
  ${AndIf} $7 = $4
    !insertmacro StarveilOpenLocalLink
  ${EndIf}
svFree:
  System::Free $6
  StrCmp $8 0 svClose

  !insertmacro ComHlpr_CreateInProcInstance ${CLSID_ShellLink} ${IID_IShellLink} r4 ".r5"
  StrCmp $5 0 0 svStream
  ${IUnknown::QueryInterface} $4 '("${IID_IPersistStream}",.r6).r5'
  StrCmp $5 0 0 svRelease
  ${StarveilPersistStream::Load} $6 '(r8).r5'
  ${IUnknown::Release} $6 ""
  StrCmp $5 0 0 svRelease

  ; SLGP_RAWPATH, no WIN32_FIND_DATA and no Resolve. Never probe the target.
  ${IShellLink::GetPath} $4 '(.r6,${NSIS_MAX_STRLEN},0,4).r5'
  StrCmp $5 0 0 svRelease
  System::Call 'kernel32::CompareStringOrdinal(w r6,i -1,w r1,i -1,i 0)i.r5'
  StrCmp $5 2 0 svRelease
  ${IShellLink::GetArguments} $4 '(.r6,${NSIS_MAX_STRLEN}).r5'
  StrCmp $5 0 0 svRelease
  System::Call 'kernel32::CompareStringOrdinal(w r6,i -1,w r2,i -1,i 0)i.r5'
  StrCmp $5 2 0 svRelease

  ; Mark only the exact checked file for deletion, by its original handle.
  System::Call 'kernel32::SetFileInformationByHandle(p r3,i 4,*i 1,i 1)i.r5'
svRelease:
  ${IUnknown::Release} $4 ""
svStream:
  ${IUnknown::Release} $8 ""
svClose:
  System::Call 'kernel32::CloseHandle(p r3)'
svDone:
  System::Store L
!macroend
!endif
