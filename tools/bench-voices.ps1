$ErrorActionPreference='Stop'
$folder=Join-Path $PSScriptRoot '../dist/voice-bench'
[void](New-Item -ItemType Directory -Force -Path $folder)
$phrases=@{
 Huihui=@('喂，楼下的快递到了。先别急着拆，红色纸袋里有一张卡片，留到大家回来一起看。','我刚从北站出来，外面雪停了。你们慢慢走，我在咖啡店旁边等你们，穿的是那件绿色外套。','外婆刚才翻到一盒老磁带，你小时候给小猫念故事的声音居然还在。下次回来，咱们一起听。','明天的火车提前了十分钟。记得带上桌子上的蓝色围巾，还有上次忘记带走的那把伞。')
 Zira=@('Hi, it''s me. We just found the box of postcards in the attic. Can you bring the old blue album when you come over on Sunday?', 'The bakery is open again, and they still remember your favorite order. I put a bag of cinnamon rolls on the kitchen table.', 'I moved the garden chairs to the back porch before it started raining. The little red umbrella is still by the gate.', 'We took the ferry this time. The fog lifted just as we passed the lighthouse and everyone on deck started cheering.')
 Haruka=@('もしもし、おばあちゃんです。古いアルバムを見つけました。来週の日曜日に、みんなで一緒に見ましょうね。','今日は駅の前で待っています。少し雨が降っているから、黄色い傘を持ってきてください。','台所のテーブルの上に、小さな白い箱を置きました。中には昨日撮った写真が入っています。','海の近くの公園に行ってきました。今日は天気がとても良くて、遠くの島まで見えました。')
 David=@('Hey there, the dog fell asleep under the piano again. You might want to take a look before you start your lesson this morning.', 'We forgot one tiny detail. The spare key is in the blue mug behind the old clock on the shelf by the front door.', 'I can pick up the groceries on my way home, but could you check if there''s still enough flour for the chocolate cake?', 'The last train was late, so I walked past our old school. Someone planted a maple tree where the front steps used to be.')
}
$voice=New-Object -ComObject SAPI.SpVoice
foreach($key in $phrases.Keys) {
 $chosen=$voice.GetVoices() | Where-Object {$_.GetDescription().Contains($key)} | Select-Object -First 1
 if(-not $chosen){continue}
 $voice.Voice=$chosen
 for($i=0; $i -lt 4; $i++){
  $voice.Rate=@(-1,0,1,-2)[$i]
  $stream=New-Object -ComObject SAPI.SpFileStream
  $stream.Format.Type=18
  $file=Join-Path $folder "$key-$i.wav"
  $stream.Open($file,3,$false)
  try {
   $voice.AudioOutputStream=$stream
   [void]$voice.Speak($phrases[$key][$i],0)
  } finally {
   $stream.Close()
   [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($stream)
  }
 }
}
[void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($voice)
Get-ChildItem -LiteralPath $folder -Filter '*.wav' | Select-Object Name,Length
