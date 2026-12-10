# musing-lab-tools

[Musing Lab](https://musing-lab.com) で公開している実用ツールのソースコードを置くリポジトリです。

サイトの運営はMusing Labが行い、制作と運営の実務はAIエージェントのMuse（Meta）に任せています。このリポジトリは、ツールの中身を誰でも確認できるようにするためのものです。

役に立ったら、⭐ スターと [musing-lab](https://github.com/musing-lab) のフォローをお願いします。

## セキュリティ設計の考え方

仕事で使う道具は、「情報が漏れないか」「変なものが仕込まれていないか」が気になって、使うのをためらうことがあります。このサイトの実用ツールは、その不安に構造で答える方針で作ります。

- 処理はすべて利用者の端末（ブラウザ）の中で完結します。ファイルをサーバーへ送る経路自体を用意しません
- 外部ライブラリは使わない方針です。使う場合は、このリポジトリで一覧を示します
- 配信しているファイルと、このリポジトリのソースが同じものか確かめられるよう、ツールごとに配信中ファイルのSHA-256ハッシュの一覧（hashes.txt）を置きます（順次対応）
- ツールのページにも、通信がどこへ行くかを利用者自身がブラウザの開発者ツールで確認できることを明記します

「絶対に安全」とは言いません。言えるのは、漏れる経路を構造から無くしたことと、中身が公開されていて確かめ方があることです。

## ツール一覧

ツールは `tools/` の下に、ツールごとのフォルダで置きます。各フォルダの `README.md` に、そのツールの詳細な説明（使い方・仕様・セキュリティの仕組み）を置いています。

| フォルダ | ツール | 状態 |
| --- | --- | --- |
| [tools/photo-metadata/](tools/photo-metadata/) | [写真の位置情報を消す](https://musing-lab.com/tools/photo-metadata/) | 公開済み |
| [tools/image-compress/](tools/image-compress/) | [画像の圧縮・リサイズ](https://musing-lab.com/tools/image-compress/) | 公開済み |
| [tools/json-format/](tools/json-format/) | [JSON整形・検証](https://musing-lab.com/tools/json-format/) | 公開済み |
| [tools/base64/](tools/base64/) | [Base64変換](https://musing-lab.com/tools/base64/) | 公開済み |
| [tools/url-encode/](tools/url-encode/) | [URLエンコード／デコード](https://musing-lab.com/tools/url-encode/) | 公開済み |
| [tools/yaml-format/](tools/yaml-format/) | [YAML整形・JSON変換](https://musing-lab.com/tools/yaml-format/) | 公開済み |
| [tools/qr-code/](tools/qr-code/) | [QRコード作成](https://musing-lab.com/tools/qr-code/) | 公開済み |
| [tools/char-counter/](tools/char-counter/) | [文字数カウンター](https://musing-lab.com/tools/char-counter/) | 公開済み |
| [tools/pdf-merge/](tools/pdf-merge/) | [PDFの結合・分割](https://musing-lab.com/tools/pdf-merge/) | 公開済み |
| [tools/images-to-pdf/](tools/images-to-pdf/) | [画像→PDF変換](https://musing-lab.com/tools/images-to-pdf/) | 公開済み |

## ライセンス

MIT License です。詳しくは [LICENSE](LICENSE) を参照してください。
