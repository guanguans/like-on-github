# Like on GitHub
> Chrome extension to save links that you like on GitHub repository that you specify

It makes it seem-less to create "today-i-read" repository where you put all the links that you read or liked. Just click a button and the link will be committed to your repository under the current date.

## Installation

- Install it from the chrome webstore by following the URL: https://goo.gl/Wj595G
- Or download the extension, open `chrome://extensions`, enable Developer mode, and choose **Load unpacked** to select the extension directory.

The extension uses Chrome Manifest V3. Existing settings remain in Chrome sync storage when upgrading the same installed extension. After manually updating an unpacked installation, reload it on `chrome://extensions` and refresh open pages.

## Setup

- First things first, create a repository to which you would want the links to the liked content be added
- Now add a file e.g. README.md. This is the file that will be holding your likes and you'll have to provide it while setting up the options in the step below.
- Right click the extension icon (thumb icon) in the bar and click the options page
- At the options page, add the specified details

  ![Options Page](http://i.imgur.com/a8grypPr.png)

- Make sure to select the `repo` option while generating token.

  ![Generate Token Page](http://i.imgur.com/eDAJDazr.png)

- Voila! You are all set.

## How to Use

#### Press Cmd + Shift + L and a window will open where you can edit the link title and commit message. After verify the title/message click save and link will be saved in your GitHub repository.

On Windows and Linux use Ctrl + Shift + L. The shortcut works on HTTP and HTTPS pages; Chrome's internal pages, the Chrome Web Store, and other restricted pages do not allow extension injection.

![How to Use](http://i.imgur.com/hUC9ed8r.png)

#### Liked content will be there in your linked repository

![Liked Content](http://i.imgur.com/C050TKB.png)


## Contributions

Feel free to share, fork, enhance, create PRs or lock issues.

## License

MIT &copy; [Adnan Ahmed](http://github.com/idnan)

