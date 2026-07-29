import Script from 'next/script'

export default function Head() {
	return (
		<head>
			<meta name='viewport' content='width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no' />
			<link rel='manifest' href='/manifest.json' />

			<link rel='icon' href='/favicon.png' />

			<link rel='preconnect' href='https://fontscdn.deepsealab.cc.cd' crossOrigin='anonymous' />

			<link href='https://fontscdn.deepsealab.cc.cd/packages/dymh/dist/DouyinSansBold/result.css' rel='stylesheet' />
			<link href='https://fontscdn.deepsealab.cc.cd/packages/averia-gruesa-libre/dist/AveriaGruesaLibre-Regular/result.css' rel='stylesheet' />
		</head>
	)
}
