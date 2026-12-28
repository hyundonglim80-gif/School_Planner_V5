// 💻 PC 파일 바로 여는 도우미 파일들 (P113-2 12-28 사용자 결정 카드 '도우미까지 만들기' - 환경설정 앱 탭에서 압축 파일로 받는다, helperZip).
//   윈도우 '이 사용자'에게만 주소 sp5file: 을 잇는다(HKCU - 관리자 권한 없이). 누르면 PowerShell 스크립트(sp5-open.ps1)가 받아
//   이 PC 드라이브의 문서·사진·소리·영상·압축 파일과 폴더만 연다 - 프로그램·스크립트·바로 가기는 열지 않고(domain/pcFile PC_OPEN_EXTS 밖),
//   네트워크 위치(\\서버·연결한 네트워크 드라이브)는 막는다. 다른 사이트가 이 주소를 불러도 같은 규칙이다(크롬이 먼저 '열기'를 묻는다).
//   📂 찾아보기(P113-3 12-28 사용자 '탐색기 창을 열고 파일을 찾아 연결') = 주소 sp5file:pick:<표> → 윈도우 파일 고르기 창 → 고른 위치를
//   'sp5pick:<표>:<위치>'로 클립보드에 둔다(브라우저는 고른 파일의 위치를 모른다 - 앱이 클립보드를 읽어 잇는다, domain/pcPath pickClipPath).
//   고르기만 하고 파일을 열거나 바꾸지 않는다. 고르기 창은 STA가 있어야 해서 주소 명령에 -STA를 붙인다(1.1부터).
//   지우기 = 설정 > 앱 > 설치된 앱의 'School Planner V5 PC 파일 도우미' 또는 압축 안 uninstall.cmd.
//   .cmd는 영문만(명령 창이 한글을 깨뜨린다 - 한글 안내는 PowerShell 창이나 -EncodedCommand로), .ps1·.txt는 UTF-8 BOM(Windows PowerShell 5.1이 한글을 읽게), 줄 끝은 CRLF.
//   스크립트 안에는 PowerShell 백틱(`)을 쓰지 않는다(줄바꿈은 $NL) - 여기 글 틀이 String.raw라 백틱과 '${'를 피한다.
import { PC_FILE_SCHEME } from '../../domain/pcFile';
import { PC_OPEN_EXTS } from '../../domain/pcPath';

export const HELPER_TITLE = 'School Planner V5 PC 파일 도우미';
/** 압축 안 폴더 이름 (풀면 이 폴더 하나) */
export const HELPER_FOLDER = 'SP5-PC-Helper';
/** 도우미 판 ('설치된 앱' 줄) - 1.1 = 📂 찾아보기 */
export const HELPER_VERSION = '1.1';
/** 깔리는 자리 (%LOCALAPPDATA% 아래) */
const INSTALL_DIR = String.raw`SchoolPlannerV5\PcFileHelper`;
/** 주소(sp5file:) 열쇠 · '설치된 앱' 줄 열쇠 - 모두 이 사용자(HKCU) */
const PROTOCOL_REG = `HKCU:\\Software\\Classes\\${PC_FILE_SCHEME}`;
const UNINSTALL_REG = String.raw`HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\SchoolPlannerV5PcFileHelper`;
/** .cmd 안 깔린 자리 (%LOCALAPPDATA%\…) */
const INSTALL_DIR_CMD = `%LOCALAPPDATA%\\${INSTALL_DIR}`;
//   String.raw 글 틀 안에서 역슬래시 바로 뒤에 바꿀 값을 쓰면 바꾸지 않는다 - 역슬래시로 끝나는 자리는 위 값처럼 따로 만든다

const psList = (xs: readonly string[]) => xs.map((x) => `'${x}'`).join(', ');

/** 주소를 받아 여는 스크립트 */
export function openScript(): string {
  return String.raw`# ${HELPER_TITLE} - ${PC_FILE_SCHEME}: 주소를 받아 이 PC의 파일을 엽니다.
# 문서·사진·소리·영상·압축 파일과 폴더만 엽니다. 프로그램·스크립트·바로 가기는 열지 않고, 네트워크 위치는 막습니다.
# 찾아보기(pick)는 파일 고르기 창만 띄우고, 고른 위치를 클립보드에 둡니다(파일을 열거나 바꾸지 않습니다).
# 지우기: 설정 > 앱 > 설치된 앱 > ${HELPER_TITLE}
param([string]$Url = '')

$Title = '${HELPER_TITLE}'
$NL = [Environment]::NewLine
$Allowed = @(${psList(PC_OPEN_EXTS)})

function Show-Message([string]$Text, [string]$Icon = 'Information', [string]$Buttons = 'OK') {
  Add-Type -AssemblyName System.Windows.Forms
  return [System.Windows.Forms.MessageBox]::Show($Text, $Title, $Buttons, $Icon)
}

# 주소 -> 열 위치. 파일을 건드리지 않고 글자만 본다
function Resolve-Sp5Target([string]$Value) {
  $scheme = '${PC_FILE_SCHEME}:'
  if (-not $Value) { return @{ Ok = $false; Reason = '열 파일이 없습니다.' } }
  if ($Value.Length -gt 4000) { return @{ Ok = $false; Reason = '주소가 너무 깁니다.' } }
  if (-not $Value.StartsWith($scheme, [StringComparison]::OrdinalIgnoreCase)) { return @{ Ok = $false; Reason = 'School Planner 주소가 아닙니다.' } }
  $raw = $Value.Substring($scheme.Length).TrimEnd('/')
  if ($raw -ieq 'selftest') { return @{ Ok = $true; SelfTest = $true } }
  if ($raw -match '^pick:([0-9a-z]{8,40})$') { return @{ Ok = $true; Pick = $Matches[1].ToLowerInvariant() } }
  try { $path = [Uri]::UnescapeDataString($raw) } catch { return @{ Ok = $false; Reason = '주소를 읽지 못했습니다.' } }
  if ($path.Length -gt 1000) { return @{ Ok = $false; Reason = '위치가 너무 깁니다.' } }
  if ($path -notmatch '^[A-Za-z]:\\') { return @{ Ok = $false; Reason = '이 PC 드라이브(C:\ 등)의 위치만 엽니다. 네트워크 위치는 열지 않습니다.' } }
  $rest = $path.Substring(3)
  if ($rest -match '[<>"|?*:]' -or $rest -match '[\x00-\x1f]') { return @{ Ok = $false; Reason = '위치에 쓸 수 없는 글자가 있습니다.' } }
  foreach ($part in $rest.Split([char]92)) {
    if ($part -eq '') { continue }
    if ($part -eq '.' -or $part -eq '..') { return @{ Ok = $false; Reason = '..가 든 위치는 열지 않습니다.' } }
    if ($part -match '[. ]$' -or $part -match '^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$') { return @{ Ok = $false; Reason = '이 이름의 파일은 열지 않습니다.' } }
  }
  return @{ Ok = $true; Path = $path }
}

# 찾아보기 - 파일 고르기 창. 고른 위치를 sp5pick:<표>:<위치>로 클립보드에 두면 School Planner가 읽어 잇는다
function Select-Sp5File([string]$Token) {
  Add-Type -AssemblyName System.Windows.Forms
  [System.Windows.Forms.Application]::EnableVisualStyles()
  $owner = New-Object System.Windows.Forms.Form
  $owner.TopMost = $true
  $dlg = New-Object System.Windows.Forms.OpenFileDialog
  $dlg.Title = $Title + ' - 메모에 이을 파일 고르기'
  $dlg.Filter = '문서·사진·소리·영상·압축 파일|' + (($Allowed | ForEach-Object { '*.' + $_ }) -join ';')
  $dlg.Multiselect = $false
  $dlg.CheckFileExists = $true
  $dlg.RestoreDirectory = $true
  try {
    if ($dlg.ShowDialog($owner) -ne [System.Windows.Forms.DialogResult]::OK) { return }
    $text = 'sp5pick:' + $Token + ':' + $dlg.FileName
    if ([System.Threading.Thread]::CurrentThread.GetApartmentState() -eq 'STA') { [System.Windows.Forms.Clipboard]::SetText($text) }
    else { Set-Clipboard -Value $text }
  } finally {
    $dlg.Dispose()
    $owner.Dispose()
  }
}

function Start-Shell([string]$File, [string]$Arguments = '') {
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $File
  $psi.Arguments = $Arguments
  $psi.UseShellExecute = $true
  [void][System.Diagnostics.Process]::Start($psi)
}

try {
  $t = Resolve-Sp5Target $Url
  if (-not $t.Ok) { [void](Show-Message $t.Reason 'Warning'); exit 1 }
  if ($t.SelfTest) {
    [void](Show-Message ('도우미가 잘 설치되었습니다.' + $NL + $NL + 'School Planner 메모의 PC 파일 줄을 누르면 이 PC에서 바로 열리고, PC 파일 연결의 찾아보기로 파일을 고를 수 있습니다.'))
    exit 0
  }
  if ($t.Pick) { Select-Sp5File $t.Pick; exit 0 }
  $path = $t.Path
  $drive = New-Object System.IO.DriveInfo ($path.Substring(0, 1))
  if ($drive.DriveType -ne [System.IO.DriveType]::Fixed -and $drive.DriveType -ne [System.IO.DriveType]::Removable) {
    [void](Show-Message ('네트워크·CD 같은 드라이브의 위치는 열지 않습니다.' + $NL + $NL + $path) 'Warning')
    exit 1
  }
  $explorer = Join-Path $env:SystemRoot 'explorer.exe'
  if (Test-Path -LiteralPath $path -PathType Container) {
    Start-Shell $explorer ('"' + $path + '"')
    exit 0
  }
  if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
    [void](Show-Message ('파일을 찾지 못했습니다. 옮겼거나 이름을 바꿨으면 메모에서 다시 이어 주세요.' + $NL + $NL + $path) 'Warning')
    exit 1
  }
  $ext = [System.IO.Path]::GetExtension($path).TrimStart('.').ToLowerInvariant()
  if ($Allowed -notcontains $ext) {
    $answer = Show-Message ('이 종류의 파일은 도우미가 열지 않습니다. 프로그램·스크립트가 실행되지 않게 문서·사진·소리·영상·압축 파일만 엽니다.' + $NL + $NL + $path + $NL + $NL + '이 파일이 있는 폴더를 열까요?') 'Warning' 'YesNo'
    if ([string]$answer -eq 'Yes') { Start-Shell $explorer ('/select,"' + $path + '"') }
    exit 1
  }
  Start-Shell $path
  exit 0
} catch {
  [void](Show-Message ('열지 못했습니다.' + $NL + $NL + $_.Exception.Message) 'Error')
  exit 1
}
`;
}

/** 깔기 - 스크립트 둘을 %LOCALAPPDATA%에 두고 주소와 '설치된 앱' 줄을 이 사용자에게만 적는다 */
export function installScript(): string {
  return String.raw`# ${HELPER_TITLE} 설치 - 관리자 권한 없이 이 사용자에게만 깝니다.
$ErrorActionPreference = 'Stop'
$Title = '${HELPER_TITLE}'
$NL = [Environment]::NewLine
Add-Type -AssemblyName System.Windows.Forms
try {
  $dir = Join-Path $env:LOCALAPPDATA '${INSTALL_DIR}'
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  foreach ($name in @('sp5-open.ps1', 'uninstall.ps1')) {
    $from = Join-Path $PSScriptRoot $name
    if (-not (Test-Path -LiteralPath $from)) { throw ($name + ' 파일이 없습니다. 압축을 모두 푼 폴더에서 install.cmd를 실행해 주세요.') }
    Copy-Item -LiteralPath $from -Destination (Join-Path $dir $name) -Force
  }
  Get-ChildItem -LiteralPath $dir -File | Unblock-File
  $ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $open = Join-Path $dir 'sp5-open.ps1'
  $root = '${PROTOCOL_REG}'
  New-Item -Path $root -Force | Out-Null
  Set-Item -Path $root -Value ('URL:' + $Title)
  New-ItemProperty -Path $root -Name 'URL Protocol' -Value '' -PropertyType String -Force | Out-Null
  foreach ($sub in @('\shell', '\shell\open', '\shell\open\command')) { New-Item -Path ($root + $sub) -Force | Out-Null }
  New-ItemProperty -Path ($root + '\shell\open') -Name 'FriendlyAppName' -Value $Title -PropertyType String -Force | Out-Null
  Set-Item -Path ($root + '\shell\open\command') -Value ('"' + $ps + '" -NoProfile -NonInteractive -STA -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $open + '" "%1"')
  $un = '${UNINSTALL_REG}'
  New-Item -Path $un -Force | Out-Null
  $values = [ordered]@{
    DisplayName = $Title
    Publisher = 'School Planner V5'
    DisplayVersion = '${HELPER_VERSION}'
    InstallLocation = $dir
    UninstallString = ('"' + $ps + '" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + (Join-Path $dir 'uninstall.ps1') + '"')
  }
  foreach ($k in $values.Keys) { New-ItemProperty -Path $un -Name $k -Value $values[$k] -PropertyType String -Force | Out-Null }
  New-ItemProperty -Path $un -Name 'NoModify' -Value 1 -PropertyType DWord -Force | Out-Null
  New-ItemProperty -Path $un -Name 'NoRepair' -Value 1 -PropertyType DWord -Force | Out-Null
  [void][System.Windows.Forms.MessageBox]::Show(('설치했습니다.' + $NL + $NL + 'School Planner 환경설정 > 앱 탭의 PC 파일 바로 열기에서 시험해 보기를 누르고, 잘 열리면 이 PC에 도우미를 깔았습니다를 켜 주세요.' + $NL + $NL + '지금 푼 이 폴더는 지워도 됩니다.'), $Title, 'OK', 'Information')
} catch {
  [void][System.Windows.Forms.MessageBox]::Show(('설치하지 못했습니다.' + $NL + $NL + $_.Exception.Message), $Title, 'OK', 'Error')
  exit 1
}
`;
}

/** 지우기 - 주소·'설치된 앱' 줄·깔린 폴더 */
export function uninstallScript(): string {
  return String.raw`# ${HELPER_TITLE} 지우기
$Title = '${HELPER_TITLE}'
$NL = [Environment]::NewLine
Add-Type -AssemblyName System.Windows.Forms
$answer = [System.Windows.Forms.MessageBox]::Show(('이 PC에서 도우미를 지울까요?' + $NL + $NL + '메모에 이은 PC 파일 위치는 그대로 남고, 누르면 위치만 복사합니다.'), $Title, 'YesNo', 'Question')
if ([string]$answer -ne 'Yes') { exit 0 }
Remove-Item -Path '${PROTOCOL_REG}' -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path '${UNINSTALL_REG}' -Recurse -Force -ErrorAction SilentlyContinue
$dir = Join-Path $env:LOCALAPPDATA '${INSTALL_DIR}'
Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue
$parent = Split-Path -Parent $dir
if ((Test-Path -LiteralPath $parent) -and -not (Get-ChildItem -LiteralPath $parent -Force)) { Remove-Item -LiteralPath $parent -Force -ErrorAction SilentlyContinue }
[void][System.Windows.Forms.MessageBox]::Show(('도우미를 지웠습니다.' + $NL + $NL + 'School Planner 환경설정 > 앱 탭의 이 PC에 도우미를 깔았습니다도 꺼 주세요.'), $Title, 'OK', 'Information')
`;
}

/** PowerShell -EncodedCommand 값 (UTF-16LE → base64) - .cmd에 한글 안내를 영문 글자로만 담는다 */
export function encodedCommand(script: string): string {
  let bin = '';
  for (let i = 0; i < script.length; i++) {
    const c = script.charCodeAt(i);
    bin += String.fromCharCode(c & 0xff, c >> 8);
  }
  return btoa(bin);
}

const PS_EXE = String.raw`"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"`;

/** 한글 알림 창 하나를 띄우는 명령 (.cmd 안) */
function cmdMessage(text: string): string {
  const ps = `Add-Type -AssemblyName System.Windows.Forms; [void][System.Windows.Forms.MessageBox]::Show('${text.replace(/'/g, "''")}', '${HELPER_TITLE}', 'OK', 'Warning')`;
  return `${PS_EXE} -NoProfile -EncodedCommand ${encodedCommand(ps)}`;
}

export function installCmd(): string {
  return String.raw`@echo off
rem School Planner V5 PC file helper - install for this user only (no admin rights)
if not exist "%~dp0install.ps1" (
  ${cmdMessage('압축 파일을 먼저 풀어 주세요. 압축 파일을 오른쪽 단추로 누르고 모두 압축 풀기를 고른 뒤, 푼 폴더의 install.cmd를 실행합니다.')}
  exit /b 1
)
${PS_EXE} -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
if errorlevel 1 (
  echo.
  echo Install did not finish. Read the message above, then press a key.
  pause
)
`;
}

export function uninstallCmd(): string {
  return String.raw`@echo off
rem School Planner V5 PC file helper - remove
set "SP5U=${INSTALL_DIR_CMD}\uninstall.ps1"
if not exist "%SP5U%" set "SP5U=%~dp0uninstall.ps1"
${PS_EXE} -NoProfile -ExecutionPolicy Bypass -File "%SP5U%"
`;
}

export function readme(): string {
  return `${HELPER_TITLE}

School Planner 메모에 이은 PC 파일(💻) 줄을 누르면, 그 파일을 이 PC에서 바로 엽니다.
메모의 'PC 파일 연결'에서 📂 찾아보기를 누르면 파일 고르기 창이 떠서, 고른 파일이 곧바로 이어집니다.
(브라우저는 고른 파일의 위치를 알려 주지 않아서, 도우미가 고른 위치를 클립보드로 넘겨줍니다. 크롬이 '클립보드 보기'를 물으면 허용해 주세요.)
도우미가 없어도 파일 위치는 복사되어 탐색기 주소 칸에 붙여 넣으면 열립니다 - 도우미는 그 한 걸음을 줄여 줍니다.

[깔기]
1. 이 압축 파일을 오른쪽 단추로 누르고 '모두 압축 풀기'를 고릅니다.
2. 푼 폴더의 install.cmd를 두 번 누릅니다.
   - 'Windows의 PC 보호' 창이 뜨면 '추가 정보' → '실행'을 누릅니다.
   - '게시자를 확인할 수 없습니다' 창이 뜨면 '실행'을 누릅니다.
3. '설치했습니다' 창이 뜨면 School Planner 환경설정 > 앱 탭에서 '시험해 보기'를 누릅니다.
   크롬이 처음 한 번 '열기'를 물으면 '항상 허용'에 체크하고 '열기'를 누릅니다.
4. '도우미가 잘 설치되었습니다' 창이 뜨면 '이 PC에 도우미를 깔았습니다'를 켭니다.

관리자 권한 없이 이 윈도우 사용자에게만 깔립니다(%LOCALAPPDATA%\\${INSTALL_DIR}). 푼 폴더는 지워도 됩니다.

[지우기]
설정 > 앱 > 설치된 앱에서 '${HELPER_TITLE}'를 제거하거나, 이 폴더의 uninstall.cmd를 두 번 누릅니다.

[안전]
- 이 PC 드라이브(C:\\ 등)의 문서(한글·오피스·PDF·글)·사진·소리·영상·압축 파일과 폴더만 엽니다.
- 프로그램·스크립트·바로 가기·매크로 문서·웹 문서는 열지 않습니다(그 파일이 있는 폴더만 열어 줍니다).
- 네트워크 위치(\\\\서버, 연결한 네트워크 드라이브)는 열지 않습니다.
- 다른 누리집이 이 주소를 불러도 같은 규칙이고, 크롬이 먼저 '열기'를 묻습니다.
- 찾아보기는 파일 고르기 창만 띄웁니다. 고른 파일을 열거나 바꾸지 않고, 그 위치만 클립보드에 둡니다.
- 학교 PC에서 관리 정책으로 PowerShell 스크립트가 막혀 있으면 도우미가 열지 못합니다. 그때도 위치 복사로 엽니다.

[파일]
install.cmd · install.ps1   깔기
uninstall.cmd · uninstall.ps1   지우기
sp5-open.ps1   주소를 받아 파일을 여는 스크립트 (메모장으로 열어 볼 수 있습니다)
`;
}

/** 압축 안 파일 - 이름 → 글 (줄 끝 CRLF · .ps1·.txt는 UTF-8 BOM) */
export function pcHelperFiles(): Record<string, string> {
  const crlf = (s: string) => s.replace(/\r?\n/g, '\r\n');
  const bom = (s: string) => `\uFEFF${crlf(s)}`;
  return {
    'install.cmd': crlf(installCmd()),
    'uninstall.cmd': crlf(uninstallCmd()),
    'install.ps1': bom(installScript()),
    'uninstall.ps1': bom(uninstallScript()),
    'sp5-open.ps1': bom(openScript()),
    'README.txt': bom(readme()),
  };
}
