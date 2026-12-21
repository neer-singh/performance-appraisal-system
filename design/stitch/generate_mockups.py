"""Builds every PeoplePulse mockup from one shell. Fictional names only."""
import os

LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAfQAAAAqCAYAAABFlalhAAAABGdBTUEAALGPC/xhBQAAACBjSFJNAAB6JgAAgIQAAPoAAACA6AAAdTAAAOpgAAA6mAAAF3CculE8AAAARGVYSWZNTQAqAAAACAABh2kABAAAAAEAAAAaAAAAAAADoAEAAwAAAAEAAQAAoAIABAAAAAEAAAH0oAMABAAAAAEAAAAqAAAAAIr33B0AACxiSURBVHgB7T0JeBRF1n3MmUzukBDCEW4I933IFQ5FYcV1lX89fte9QBEVVmBdXCHKeiEqKAoeuLu66i6u7M+CKIfcBMIpIQnkIAm570wmc8909//eJBM6k+5J5syAU18m3V1VXfXqVfW76lUVSQR44FatCjUmJT1LjR27Rz516pWuApfjOEr9298uklZWTqAWLVpDkCRNcBxcSIJj2Wt5TU3jR61eresq+IL1egcDDUuWpFBXrhw266ArKepmodDXSqWSsAwc+Iuozz/fdTMheOcvDNTdc89GZXX1ap3V6rxKqZQgadp5Hi+kcghHB7CE4piZN29FxMsvb/FClcEi/IiB2gkTtir0+qf0LNtaKwljSxobyxCzZi2PePHFD4H+c62JAXAjCQAYREFAZq6uqVmiyCtI5YYOPQ8Zu4yhm44f709WV+8gCgqimt54oxVmEgi9NCxsQN+FC/8HmP5fA62DWwEN3nQOA0YjweHPbG6XnwXizWRktIsPRvgJA9AnnMFAcAwjXiEI2AT2n3gO76ZgfUADxAKH6R0wfbF3g/GBhwHOYiHY0lKavHhxbUNBw1cAYWMgQRmwDL162TKVWq1ZSmVlv8aGhkplKlUHYrnv0Mrt3Elrdu9eJikujtJDNaRc3rYys1nC5ef/ufbUqe8hobxtYvDplsMAEmEM9mvzk41wMyaT/Sl47QoMYJ849osjHB2lO+b39NlZfc7SPK03+H6XYIADy521pETZbdMLPBNel4DSrtKAAwghRGauMFuXUhmXX7M2qKUM2bVgmkJD+xPXrj1qQmIu8IFaAGYqP7+vdM+eR0FLb+EG7XAdjAhiIIiBnyIG+FM3P8X2325tBh4Allk2oFTzFhx3LacU6Gjt6tXdFXWNL7CXLr1haWiUMl38MXBZWTLDt9/+kSopiWUEmLmtCRBv0YPufvHi043vvddPoFnBqNsEAzTLittXb5M2BpvhJQygKR5pBsy7BkMQA/7AQEAxdGTm7I2yFez13NUWTRPNUl2v7DaeOTOSunbtfhPOqYoxdOgpnA+gqqp6UmfP/gaFAH90XrAO/2OAi4tT+r/WYI1BDAQxEMRAxxgIGIZuY+YlNma+ytrYRHMBwMyRMXNnzjxJ1dREso6WAkdHGNTSkemXlz9u+fHH0R2jPpjjVsMABWNAOnVq8q0GdxDeIAaCGPA+Bji5POCsdQHhFFezYkWCtah8JVGQ+werRhsQmjl2v/7oqVHk9eu/sGnnfIYOzByXLxDgbQtz5q0jBX1v5bW1PfRnzvyhsLDw8b59+xpbE4M3twYGYG7MGaCwZCXBWXowzYcYoCiSAsEZf94ILO/bdSzPW3WgEAhEwm2AH+Q4ehnYBmdBKY4w+vL5KNT5AdT5NUk6WVLgSwgCu2xcrkzHxdFHOK5LeWgKQbBgOW6lWV0KDHaZDpi5paJmJVmQ8wczMPNA0MwRLtTONW+9tYyuqYkwOxAQ/EjpPn1K2Pr6SK6uLqxVe4d8BnCck2VnL4g/dmwcFHMKy/JV4NLSlMTevZHa6upIc2EhSdRroSrH5VZg/W8zAWB/drjK7Jns8VCUPc5+FWuIfYkXXGWQVxoezlgkknrVu+/WwcBvHWxir7fGA+HjNm+O0OTlxVI5OTJzfX1rkr9uqMbGns4IPaS51J76N94ID8nNjbHcuKEwV0J7WtFsv4GWdYRfx8bb8W2Pd3g2OzxjNlXv3oRk8Ch9w5w7qnv87Ge4WMOlAIKrVPvaa5EsfA+UWi0zFxcThBbGm0BdYgXj2DBKJOpup06Vi+VxFg9CdK0iJCTbCkuHPA1Whg0nzKaeQp2JxFoilxfRJOkyntrABQKDQqEgLFKpuk18Bw+wqkZmTE9PsObnh9YuW9YtHBBX7eelb8kyGfmW2Wz89JFHasnk5LpNa9fWpLryLbe0ERne+Pfei2KvXY6gajQ3v+nW4Q83gveOSOLnc0izkTxHuueQh/cok6kIS2ysNmrz5lKX6FNLGShZwfcgI2pqpiWvWOHZGOHB5eoto1BQuVqtuudf/lK68YUXKrB/upSh25h5efUfyOu5KwOJmSNi9UePjuIKCn5uQuLBY+gkbDIgjY7WE/Pnv8GdO3cHrdH80my1gttjsxCOSxpgLl1lPnHi6ZK0tIu9pk41uNpRnclveO65Prp//esOqrJyHKyPHkmbLDTLAaw2rYM3k0JCHMN7pkwEaYZnGgRvI15xcwwA3wQfBLaBBnAxHlYWUDQYGPBVvnXCETgc3UwzWWQ5sFgYTUAnTSYpSZ8u3bBhPwz88/DRdCjl1+3bF960fPkAdX39LLnJNBWIdjSu8XdatyMsXni2lpVFscikeH3uTrFcXp68dOnSQVK9cSbbpJkGa9vjSBrwxOKGJ3C1AN5bppVIE46xztQCnYE4xnXY9vzoo8faH6AMkDfksOdRa8D+gWRcv01V3SiOPGj6Xrtx41HVmjWVrXmc3OwEDXHu888n6p95ZgQw8nG0lRnJ6HXRFAiuto1VXOgjOTAlYG4HoLrXnVQpmkQlJv7bKJefNXrK3CQSgqqrmy6pq3vJLLCmHQV2a1TM2xZVSKYoMJ1MkKhUhCQuLq8z2VO5VOrZlere6m/+b5SMJu4jmrR9Iq/lJpE0FWb7FjpTiDfy4GdHSwgpxzRxSmURlZub9uTKld+t37//R/Kuuzq9eRYIJhG169ePlVSWz7DWq0dyWm0UZUWjJQ7IljGKpMHSck9bgA7xxq69LTiGJbDCyAhpQhIY48KKZhivpNxKhHBMnm7lym0wvq8s7gR9soOCVxT4SYsl3JqZ+amMooQg4mf32T1unhTOcRUgVB975J03tqcSRFaXMXRk5uaKqlXU9bxnA42Zo3au3rhxuaS2tq12Dh0pAWJADBp05J2nntrx7NtvnyRKSuZIysvj+EPKCEKALD9/QcTJk+OhN094u0crN2zoa8m6uo4oLX2Aa9SoUEtCki7wKXhUNX5HrgSEwf6OVSmfHy2lF5o/+ugxiL7mrJz6gwcj5Glpi5UlJUuMpaXjLbg8EHDt7fY4g8Gehl8nA3V7Eqp37lQ1ffzx3KiKymfM5WUzWR1ISK3tAebt84A90TZwFdWEubqeYKPL7iOJ0dtKd+3a1PP+++va5mr/NGPHjqEhNTVPgwXoQU6tjrJp5NAWlPNcDSQwSrBmlbn6nj1/5EcfXYd7/HkcqqZNi5SJCG1objcb9efjDx867XFFWMCXX3ZYDFdYqKhYtXWYrApwXVTwM6ZJF42CGwsKBAjFHb7v7QxQK/QxGcvRdF+rTJYS0rvPg7rwU6lZWVnfDBs2rEN1uH7JkoiGY0ceVVZVrbGUlvRGgRKpgzvjxtttAxECBARpisVsGjzjwIHF8FTtUh0wPmCDGYotLo526T1vZ4ZxAd9TrKK6ekR3qTQu68iR33YJQ69ZvryHuaL6OSovd4W5SUcFipndjm/N/v2jyaKiRTbtnKed2gZjbGw9OWHCK6kkacziuMxPSkt3StXqJxm9nrbtCgWFoJZO1taq2MuXnyrZufN8r8WLvaal7ykvDwl5+S9/JrKyHzfhrlmo5YkQJnt7uuSqMxCqK5kT9JFRvwOKhFvlCkqyQKwo/auv/oJJS3uTKy6OsMIgtQZiezqJRGiPRPPShvvIy1c2MUU34hkgyFa/O3iKMADGQtCVlRHSSz+ujo6MLAdYt4H1hC+Ltmnl5cuXQ5UfffwnNiPjYbNGg8TDo7FGNzMm0fraVO7jByB8TmkfKZH4ba0ZjhnT++/Pjci9/iJTVDiRASuXxT5mbNf2ApqP0WMrHj9YK4roJiMhz8sZRLDWt/rGxqJAddZZ/SjQ0rv+/ShXWvqqRd0QbsHvOcC+aRKnRqurZ4YWFwyHthx21h7BNGgPGwBtwj7SNTURsszM+3pPmrTd7wITMnNZTR0w85yAZObcvn1yIiNjGV1XF9E6N449CsQIprJYevjwXfc+9dQ5jEKHEeq++z7gevS4DvNtGNUaTGjKKypaEHHlCmrpXgt3pacPYvPyHjEZ9GC18ozAeg0ooYKAEJkNoGlXVc2CZFFlu/GTT/qY09PXszduREDugPvwESRXgvaDDwZSly68bi0ojAejdLPA5UoBPs7LgJnOWlFFWy9cXGP+6qsBzqobevLkQCIr834dMnPcG91hjDt7N5jWeQxUbN062nz85LtMft5EIzCaQFiu2wZ66HcT/KgbRQnmyxnPggAi+j3je4qCgjlkTdWrLDJzD4XANnB48QGVLwotmwzZ04vFdklRqEAS9fUyWI31mF8Zug6Yubym/jkiQDVz7A1Dbu5orqjoPsd5OgkSs4SEYuqee94/ytNqwmbOvMqNHLldFhZmxvl1e8ABQzc0qJjMzKe53bvD7PGeXo3nzo2VNNTLbZ0oWBhqZ/7+CQICOhBFMMUlmGizcgnmunTpQcmNG72d2fBQVPL1TxA2oUheHzsmI6GzHjnxeyK/INHSVr5zzOqj9sDcHvQ9/prHQLtqbRFoMaCKS3oazl/4NQiqojTAkJ19B11frxAfazfL70z/tOTuADM3y/wp3FXu3x8akpb2PJl5pa/R5hvhHD32/u346to30xlcm8HvgyksnE1cuBAnlj8NHHWZzMvPkLV14VZkNE5CZ8aMr/KgtcgskVgtlZVuH86Afg3++jlBo03QNoK1ltFoHndqdnJaiIuJtSufSDSX1ayi8vKfMWsDz8yOzckD7dzy9dfLaIe5c+w0SUgIY+7b/5PYBQt+dGx6+LPPftmQl7dYkpU12QJ57cEIxF9eVbVQW1JyNxDOr0HDuZloz+Ti1XzmrFxpd2BzfBdGP0VhlzonCo6vefrMoaOW4AZqQHb04EMjYm5PBU9R5oEH5qCkLKb92ZYPNQtQncMdCl5uBOhjCfQRyGQglDkrw4mHtXrfvp5cbdVDZjPMk9tNpjxYEDJYeYV+PSDvoanbFVix+Q758ZGPFT7c0B6SY6E9/AwtwEA+CxxgAgcNLdxZU7MBJhHBXb19YKzWUXQnmAw6kUGDGADnpkTbvjhoOxB4Fx2QBIq5raLCsnKHWm+ULDRaQOYVGDP2xmIS4JgjKSmMG4E+tWe0X3l0yB7V5tpm7EB5QOKwF21z9o7jrOVFBuJlRlO8ISOjL0RVtCmv5WFcTs4AQ1nZRJtwIsLQ8ZtGhQe+AYvN6dXWHIc2tXnEBwAYYcbQUduac4n+h5oJqYyyWuITMiMffLCYSE0VzessgVQocPqoDaTO8rudhjSJYWjoHFEPPHSQY7Kznc8juQ2Aw4uNTz89kczOf5EpL18AHtBkoM2Z28FNTEtbYL127UETetHyiKMMkTV4cHrMY49uI7Z/YM/eeiXj46vq33lnlaSx8d9gOu5u364WBy3T0KCkjx9/uWrIkPPxQEJbX3LzhqnEqU/7yHYoBKb9ZP0H7KNksEzGKWl1eM+TR6DRxvz82aRO1114TkkEVqizFyzbh496gBWZBpp0HQItkbDSpKSTVo3mJDihOFPim99EAoJOi060aIcqWh85laq73GyebK6uHs04YdqtLwjcSCsqZhA6fXe9SJNphdwsS0w8ZTaasji9vrZ5uVonOgqz4JjEtrUqPXDjSDD56RJZN6m2aYK1tm4ig/h1COirQNbU9r133z4YlsIMHfxA2neKQzkUaDnSnj2/t1itV8DzF+zF4u2BeWmCkcsvOxTxk340fbunu6SpCSxuIoMGsIOdQEdG3WAVij2cQlHbjGNxPNu+/Y5WAmA/4Q/HEOSllIo4oHPDTQ0NUzlNk0SwdACRA/ptvXy5dRQ6dp7p2rV5Ep1OZXYcmy0ZsZnS2G5FbGjIMdZqKSRCVM1w8McN3tvhx5pszwhrSyFWhE4QwpYMzi8wZgkqPkErHzXsADlsmMtrY1HBg7OUddTQoVs5iQTd9n0btFqOVKsjQbi+l6mu7tf+a4bqgdewarXvGXrts89OIq7mrGMqKu62IjPnMUrfYsG10tHTGjyynyQbG5V8xkRB51GRkU30xIkfkFOmNIiV2rhixYWIq1c/h3Xrqxn06GxppxUGI11YOFB55MgvQbJ8A+IF+0Os3Hbx+LZ9YPMSbYNMKuHoYUO20mPH5vOSfHwrJ9hX1yfJSKo7HG7Zvi5xOkXAPARMMgu8A6WANEqQERFN7LRpf4GlM+mm+nqUhn0WInr1itRlZ0+FPQTeIQoLe4ru2+8EAmiq6NQKelhx0TFn6XGTXpL1TrimKStrclJU55ISEhzy9SAI+MMQzrJh5v37J5LnLu6gGtXd+GPalgEILmk206b8fIHRZMtBsB0INhT0ERUTo9XOnPmasl+/LGN2tlMXfnQJViQnW4nvvmuuIPifYOqqOZsVRAwX8H1IoqIs9Mjh7+t79PjcOm6cRixra3x5eeut6E1FWwU7AgJbVjZUUlL6AJOb9zCh10cIskz8Xp2MC6aqIpxuWcbqWDfSKCoySsMlD32dHDP+IDgdVxLjcLsOCA7wNEe2/Bdqj7P8bV5u/5AA3813S5Yw95CkzW2nfQ7nMWhhAP8qvXzmzC0hS5b4/IyWigsXCNXRoyFkSUkdefLky4xOh+aN9kDC94j2WZ+F2mdXTZJezVzHBjgzRwRIDx+eB16Zd9jWpfKkSylIc9b4+P3knDn7AInC3Afe7wte79Xbt38sLy9fJM3PH2SnbDj/aG1qoqgrWY9X7dr1T29o6aIdBuZVTU5OccKrr+aJ5vFBQs3wkXrb+BLFjuuVIpfhwsK0N9asSRtFkp1e++p6Ta1v6Idx3H9PLV8+D47JXYLe6S4HkakFLEcK1hNTTMwPyg3rjrlcrnsv6I9w3HcjFy26LgGGLmTe4LCN4PDmdsD3u3WzXP3jH3PmkqTPCZvbcAbwizQtAwOwuKwqASYITrc5uqef/ix+xIgqHzZFD2VX6P++M4dg/h0K51c8ZnbCuEXhMBlgUAgTAim0lE1IzG5a8/5nvXqRoPV0YVi61LPKwU5qPn3aELp0KeLNH0Hf+MUX/7KePr0KaKOwsAVQiErnnkJYt+yZqdKrV9bfCswc9msPZ/LynuBQO+cxc9RAiIgItWTw4K2RI0eKaud2XC1eurSQHTBgKxUOKzVQkm0JqFSTZSUDpCdOPJTqxAnJnt/ZVT5ieC8YS6JZ5DLYksLPgXR08fdG/dhGMMODwumzMeoIZhZJmgm1+mA7U7ZjRjeecQ02JZW7tGOYG9W0eSUF7JJ090StuBjaJrtbD2hGB6OpTxUDtwC7VV6i5a3WPCGQUaHgwlWH44cPrxFK93ZcyK8Wl5FzUj4iIiO1aCVzOVCt2761e5WmwRmzR/eiXj0J35up29Xu/QhSqRRQk71fj71E3bFjZWA1U9v8iuyR/CvQTJ8Qy70nTvST6pp+TVZUzg9kM7sdF4379t1FlZZONTsMYClsVcn07v29asmSdHteZ9ej4OgEpvmvyD59zkh4goFtLh3MJLCd6a+e3LYtyVkZTtNg8pzuP2CgM4bu9H1fJVIiS3aRKVMdyBc8PPkKPFfK5bKza5xt/epKWW3zohBm9cn31raeNk8kGeqE6IBZRS4HhuJJEDL9eVLeT+3dDkQhCmgQFRpaANZBN7ire8gMe+KJS0xISKFtZY+rRYBrnXiAlT+hYeBb50sRU7z2Wz0lwWwG0iSizeF3iL4Q3m7kk797cvKX27a9eDVUqaSjotRer8DLAHMwdw5E/AlOo1Hy5/dt2nlkpFo6YsR20oVDVsIfeqiOGDr0HTIyUoPz7/aARjXYprW/7PLlh2He2G20cBJaYS/zlrgiwxbx4oNJZBI110AKsNTGdwA5CIxd3m4kAp4ydN4Y7/L23IoAoLzrTM+DPgI/hZuExA9tBHAMpFxWK6oJegADy8A+08HgFgZKce7cScCdBTuQD5287ZAEggO5dvXayefOn11fW1s979U+vQ+/OWF8WuLJU5ONDQ0x7jgZOVThk0ftoUN30WVlU01IbHnaBpi6OCYhYW/4n/50hli7tvN1g/QZVlj4XWNJyffSCxcWt56jDmWDsxwF+8P/qmrz5i/dnksXk9A6D+GtkxN4K9ionQ7iW6cxtyekOA8PB8T7leHcVphEgUpshIOwhIilQ0LkcAhUOGwe4p2mR6N7oniAuUUw3chg+h5q59FE8TdcSOnEYhUXSgtmdcCAVxg6MvPXNrw2+UrmpfWVFWV3GYwGIic3f/prkVGnX54w4XTkyRNTTXpDdDtPWwdg/P3YcORIpPXdd58Az3YFXztHOHDpGdfQoKsZM+ah6tGjXQKt5t57CTo5WUfjx4prrFsCboEoq6kZILt06RGYS8ftY/1mRrPDcEtdYQ4dPK3EyN0t1ZSABBaJtacaekA27BYCyrZcU2SIQ/9YwYzKXcm+07j8mejmpVwekgyYk3fqlgImc5aWkqS6sQ+D0oQIaKIY7mgfDFxvHww+w4DHDB2Z+QfvfjDl7Ln09UVFxXcaYd9fCuZNrRaT/NylS1M2TZ12+vnx48+E/vjjXFOjRtaZXad81lp+wQC3ZM2au7iKiimO2jlmw7XRsO/1AgnLzue/1un73FwprM1tJ+HCqVsEWVz8v8teeumrVILI73R5t2tGH1q4fYKyQDObd9RIG1UWzgR7AAgnBGMDBgPoaU7lXE0hackMZ2v8Ow1wR30O6TguGINe6myjG9H6ZDBj5WRYuXL6sGgdwQRhDIBFxSOGjsx8x44dU4+fOLKu4Hr+nUajHgZD8xQkXg06nfzY+bNTJOMmHFo7eswZ2blzk80Gg8xRGxaGzrex3NGjEWrwbCc1mnbaua1maBtIxD3dhRUZt5Ad0qal19cPkJWWLjnCcetSYLmbb1sauKXjHnI2j/JbaR7WGay4gYuz9K7oCg6FSoGKEU4k7kENXQA5foyyaczQD/b+EKiabdLiTHsH3qUCL7obZYelI+YvWL7vXFAEqwtG3sQACn83n1y7A2ZOffXVV3ccO3x4/bVr1+7UwxafdmZuLwn9i7TqBvmBs6cnb1MqGrnhw85IJbSZv6TLntffV823386XVFZOtjjRuNA4hEdpuvNzZhhjYIMdurz8sZFffTXGq+3GD/Gmhd+rRQcLa8GAfQcrAYTAufQCsV0c5WwgdjFoweoBAx0sW7PhCBmrP39oNXOLmQd7tCsxgE5xbjP0v7z4Yv9D33//YuaVzHnaJm07Zm5vGDJ5Y5M25v9Op035rHv3Rio5+bwElmJ0pSaj3rs3is3PXwqb2Qtr53bgfXRFB0GurCyeTk//PWjp3vVat/hjDxYfISZYbBADPzUMMC1CYJCB/tR63iftdYuhr16xYvT+w4d3pJ9Jv7MJzmLtcKUPDNaGmrrYTw8enLMhKrJWNmvGIZkM1i6jRunvgKb0PXt+Ky0uniaonSNMvvjx2wn4MIFJnrp06Zejt251b46eX579vivwaa/7drkqQL4KEtfbpTcDvx1W2H2Uc25GIdGfJ4B+QB+FJnECH9c/AQhdnkPf+Moro7/7fv+W2uqaKeiB2VnHGjxlSqvRhOw/kz49eu7c4yvHjDnEnT0/xwInQvmTgMJ55/H1BQW/Zw0GieP8OE4F0GA9gEMQ2na9ncG3jW3/hPnszIDn7GUrF/Z3N/Oc5NA5EJaiKMn09OWXOe6gn7Y3bQ9zMKYtBmxzmm2jbtunoAAY8F0LxJGgB/RvpEJCtZwTB0f/NAR2IgsJJaikJLf2QPcPjD/hWmD62CWGvu3dd8f8Z/fuzVVVlVMZKwMbCbkmqGF+fVNT1DdHj00Pv3v+id+YTadhj/Opjqeb+bJLGnbtekxaU9PfxGe+UCEyXWlMjFHSs+dmLiSkyHZClX1+HZ2d7PcIHO5xjHGOgS8ISJt3T6PhCvK3lDQY7pFkZ99t5R0VigxeXlg4te/rr98JRf3HsbjgcxADPsMA+mHh0aqe7OXuM+CCBdswADRJoQTlYszYv1fJpbu7HCswOyAJlRNcXFxul8MSBKAtBoC3womUnWfo4AA35ovPPnu3rLR0stlsdWtXQIQAmXqjuj76Hz8cnq5Mmbn3EZaI5DIyks0ODLYttN550u3Y0cPyxRe/ge1o6TbaOdQNe6AT7KhRf9OHhm4hhwzREbW14pXW1YmnxcS0SbPExhKxcjl5paDgWC+Doac0J2cE/+AWTq1WMhcvPg2Hou7vQZL+2ui/DYxd9RAKPMUmKIkJhmLxXQXwrVgvWhxwZqud7I0RmBAMgYwBnM7kVCEFf1q79ligwPm1RydGujXLGyhND2w4gI91SkPfs2fP2E8/3rGlqLBwsslkcZuZ27GBUzC1NVXRHx05Ojvq7vlH79FoOK6wcJid0dnzefUKlVoef/xRCpaMWRyEB0QC2717nmLUqE2RS5dWerVee2EclwlHrG6HNejvWWDHOLtp3qall5RMVv75z3dB1ltSS+dYAWuFvd0dXbEvhAJKnGDNgF3IPChcqOAO4li+KaaDvK4mW63+bQtwbM5saiO7tgEZ52491dCDQlcblPrkwWQiPGOiPoHKrUJJOGvGrReDL3UKAx2KS8ePHx+Lmnlebs5ko9HsMTNHqJAGIC2pq6lOfPfI0Zknpk27pEhMvI5HBfoq6Ldv78EUFf1OSDuXhoKuOGLEJ68vWVLoq/qh0Zx1woT/Wrt3r+AvKMW5dBb2kSeuXFnOlZeH+Kx+XxbsJkPH89A5kaVeOBLo+npV//ff7+FL0B3LlvTvH9VOmXXMJPbM85twzIJL2uBonSHQ4g6/Ocd33X0+D+ezs5XVPUSnXuEb9HQyFPfih3Mw3UaZu23z+Xsi49Ln9fIrsBFK2P6V4/wtCPKh8OI9LAHWG0ROcvJiNT/hopxq6BkXLozb9PY7W7IysycZjUaX58yd4bWFqcOpoiW9Np04Pi1i1qwjw04cjzQWFcdYae/SvFSOk1hWrXpO0tDQz3GZNiKA6dcvp3zq1H+l+ngr1uhHHilvOnz4H0Rp6R8ZHsGwwHy8HHasa3rlFc+0dHA8JFrm7p3hPqDSRIQ4PMaW1mjCjPv3b9Bv2bKFmjzZyRyIF1oEUyxkaanccObs7wX9IzpThUQC51kI8zYz9DFZU72oaf36H6U7dhwlBg0CmcXxqEkYnbik05PNXkCbMxcWEmRubgL78MP3csU3+sFZvgC9AFzIJzzX0EkQh2+rAAwUjifp2uO67Qi1mk0EV1Q0y/SPfxzmoqLab3QQHg5ZeeMIb3njx3aankqlI3v1KrOX2VVXs5Ul6NLysdrtW+dJ5t19o6vgkCuVJjIhoRiVrK6CwVf1ijL0zz77LO7NTW9vysi4PMlg0HuVmdsbg7QPLZwFBQW9XySIcVtmzPg2UfvdAq6uPoZB5uSlsPrw4ZFMbu4jFpw752lRNu9zlcpK9+37ys777y/xUnWixQCxZ7XvvfeFpaDgKbKiQmWHBa+MVqtkgdFzVVVpZHx8lWghThMAZ8gQbpGAp61xNC3a07D9LiUpLl5g2rUrmTtwwFNl0jlWYBxyej1N6vWDcCMhsUBJpaIDkzSZGliGAb23/f4ODLxF19R2Zw8cfkGrlC2hFEquHY/Falv39haHQQy2ZqYN7+H2wjqdgtIbE6wmPey14ERA5p01IF6ucAqexsUZDBrgFD6dLROu3YexTvrf67Ui87VpN1CywMgywywNnXV1blNxWT9KoYCx5TAukJ45vsc7shjWIRHk1ClnQM1/BurBsenb4GTGioUvnasoSyK/2bXFfOgHvW0jsg6W7HkdWJImTIzF2JTQ4weVWr0ZTsWEs2hunyDI0D/88MPYz//6941V1ZV36HW+YeZ2FKJGA+ZICpj60HVh4dzGubP3RX333b2cRheBA8DjgHPnK1Y8DOedxzme+CZDgtQ76dSlpKS9vtbO7e04t3Bh3qjjx7+VV1f/j5FHOKxwH1JZOabp008fhY/vbTHpEZb/Ub7/Ku3Q+vYKJncTZTJdB8efpPaqRzPpglUBoWRt7XA4KAcN9L4FCIkRMnaxWmC8WMrLc8SSDRpNLiWF1ZBQQPuVurA/NhwdyTXW9+I0dC9k8K0MuE2BkODJsLcBD7ICTIOgYIKO7IIB4xVKipw4iiK+/FIwS0eRNAgfpurq68CSNB3lDaYLY4AePpwgyytACEN5tX3HowMEo9dFgJA2xpF+CZfYdvzgaCYH9nfixStcituxNsuj8KCzxVosEktN7VAOT45r31y3q3XlRVDkuNDa2sFgLTOB9XYj0H4h8uNKkQGTt53ovm/fvm57d+9+s6Ki/Bd6nQGO3fE91luYujQj80py6vWCoaZ587+XR0VYSZuy4xmugBGEW6/lLICjS2EA3WwLicS7WzeGnjp56/Rly/wmpaXA2erwEf8dzGcMWgjsAT9cs0YjY86f/zWczx5lj29zBRORuaKyCNem3g5hMWp2cXFXJU6mCRBDaMVBBzlcluHTnzNmDn3FgfWDDgu7LoZ7duHCUi4svJ4U1TpAeAUOyzHQDiv+oE22q/25JQ6OmOTc/bWUifWIMnNoAAUwkhERNXWLFsKBdu4FHIXSuDhNym1EEN3DhPtvhU+fnm9VhWlJJ52FZIKDHeXajxX+uLHfO4wdkxkUJj8aUMDiJi4RNwvpLAibnBngNXXNjzVbSKO6Idacn7vs6V27urvfe13wJo+HCdXehqEfP36x2ycffrypqOjGA7CTmaqDd4XKczsOmTqYxKXply6N+GNxUSw3Y8YeaagSVBrP9FHLt98m0TptP9SA+UGGps3Bgw/ljxt3iB/vj/v6GTNOgzBx2tE7xAoMhaqqGqw9f36UGBzWixdz3ToFSazArowHAUXSp8/XFpXKwBduBEHCwejrn2DFzZHIvCwhIRpu8OBMsWwlw4fX04k9TsmlgoYv3mtYmq9/vOocb+FbUISGEGT37v9ISkp22zcBph8ISVTUj47F3+rP2DOEBNZX+CEUDRlyg0pM/EEh5bvKClXs5nixEXFbi4QK9XocFR5eY59KdFq4m83xzmcD526BCY2qrUmQnD+f6BROgUQO6bRKRUWkpPgPsXY4eFPG9ij+tZWhZ2dnJ2x77/XPc65m/9Kg16v42iz/BV/e25i60ShPO3t2+qr6+m7UvHn/lEmkFjCMu12tAU93YzkpvwQaNbHERLUiJeW5MSkparcLd/PFvljnpEkf0OHhAMhNyGzri1hWQhqNjry+tSZSqzOLjiL4eGVS/7sowZGIbktdKqs1jUtO3hGKm/LwcNHa4EC4AbiU8CGBY9HXFwYOLBADaTxJWuhJE99mY7vpaC9Yl8Tq8Sge2hICc6xsUtIh2T3z34Zvzi1zIwpglvBwhp448aBH8HTRy3TPnjB51Ur+bkIB7aJCQoiwaZNEP7ObmT2/6wsWO8W8u19g+/WtkjnR0j2vyT8lyEcO/d4SHtmIW9UGdgCPexZ8dGrKXR7/NIwRMiGxImPGDN/69TgicMoUgrLtK3GTZzhmsY1onU6XsPHV1/+WkZGRYjKbYWrZL2PZEZbmZ6gbtpSVnUpLm7jOYOghn3/nAYUMiD3PK1z4ReFY7q678onoqCIpdIItwFUOzIMaP/5TmURyTfgt38dWJCfvtfbpczSER1SkwBfZhIR8bvbsS2IQsFT72dnWvOhzgHvk+zFUwnQUGRETx4pZUjpg9WRqqrX+vvveZGbMOK6EfkFhK5AYOzIu7CNmMGhS48e/npKS4pQAhNH0GXbIoHXSiHBLoDF1NOuGyuSwqqPPQWvfpN+HPvigm86X4EgNY4waODDtrz//eZYfh5vXqpLMmlXLRkQQuE86P0hQ2I+OriUeeKCIH+/Le1mI5JpiwX2r6AH9qkPAn9KZ+d2XcHijbHlIVBE9ccIOZXh73HqjfG+VgdO5VLf4JvNDj7lmoQJ6IFWpCPnI4d+MjI/360ZgPXv2bHGaFccCBRps0h9WrPjbhfPnZplMJq8xc1z64e4PBQqT0SA7cOjQHS8YDDpi5vQTsN1qRzYpwVZG9O6tpkaPfoOOi2NQKFCAqZ0ZNuy8afLkt8jFi9t+zYIl+CZyyKJFTfTs2eusiYmlSEQoICxgfjaRkye/oBowQHSQkWHRdKu4BTi2MT/bFYy4NE3KEmJbk30DedtS4Ww3CRUeGtK6z7QdJsyGWmq4CvtNQBW6WU6/hQtLivv3/19i4sSX6N69621LbVCAs5fVBVdcH49Ok5LoaIIYOfIAOTvlkfCVK0W1c3tryKVLLZERER8y48c+L03qbZCBjZDD/WS6oA22OhEwYOQUwCAFvxRiyuT/GKakLI18550b8J2Ji/r2BjnCDfEUCl19+jTJZs1a/1RcnNae9Va63pg+PZ0dMuSvctjZ0WaxAx8N/A6liYkMPW3aVkVZWam/2oN0qDo24hv5HTMXcSOS/y2NiTYqJCCYW1q+AQTEsR86/eyvVjTXg225MWLURuvEiX+TRccQJL8N/gVFvDagtcqoCEI6cOB7P86eXSaaEYU93g+PJ1UATWCGj7hQNWnS9k59P6KFe5DAg4kPH95LXl6X+u2p4ycHGE1GrzBzZOI0mAVkML+G924H5FUEJz+dcWXh3wYNWvO7iIhz7pSFSD+5e/eX4+Ljp8j27/+VJSbmpHzChCfC770XXEu7NoRR1FnTwoVLLenp/wGrtYUcP+nJiJjI/zobKCGPPZTD/nCYIa8X0vy5dBo0ZHrkiEr1b35TRWzY4LeG9cOVzIOGHqTr6gcysFyqNQATkfWMJWQPPJDdGidy09LeYm7Nmrf0c+fupYqL54PT4jpLZqYUneGEpn9s8chYvBHgIyVxuR9cMZCwlEgJ3sd0aOgX5pCQ/8Ik8ck7hg+vBjg7VSG5aZOuOjX1I2XfgVmstnGZrKTkXn32NXAC4uHHG3B3pgz4BiXRUYRsxowqcI5aVqBSnRq+dhW2pcOPE5ZJEaRS2U6LlYNJmps58+MCpfJUZ0AIxDzDhg3TnkpNfX5MdPRBOMPhz5xOl0yYzbi8680L/fodme5nYb/X4sWGI6mp54eEqZaFzZ29g2ponCu3Wp6zZlwhWJ37RyLjdCUn8e9S1hEPP1x1aPPm56fExqbRDfXvmNLTQ1nYH8H+fXXpeACaIe+eQHCzZn+RO3jw1hQnU07S8eMJKdAfKTJQCDKcdouMvMglj1rSb86car+3AzR0yYQJBK3Xt3WLRj6L+IXw/7u2de9wDTCOAAAAAElFTkSuQmCC'  # inline: Stitch blocks outside image hosts
TABS = ['Goal Setting', 'Self-Appraisal', 'Manager Reviews', '360 Degree Feedback', 'Competency Assessment',
        'Rating & Calibration', 'Increment & Promotion', 'Performance Improvement Plan (PIP)', 'Human Resources (HR) Dashboard']
GROUPS = [('Appraisal', TABS), ('Administration', ['Admin'])]
MENU = {'Employee': ['Goal Setting', 'Self-Appraisal', '360 Degree Feedback', 'Competency Assessment', 'Performance Improvement Plan (PIP)'],
        'Manager': TABS}
MENU['Admin'] = TABS + ['Admin']
SCALE = ['1 · Unsatisfactory', '2 · Needs Improvement', '3 · Meets Expectations', '4 · Exceeds Expectations', '5 · Outstanding']
COMPETENCIES = ['Quality of Work', 'Productivity', 'Communication Skills', 'Teamwork', 'Problem Solving',
                'Initiative', 'Time Management', 'Adaptability', 'Technical / Job Knowledge']


# shared shapes: every screen is built from these, so spacing and corners change in one place
PANEL = 'rounded-2xl border border-zinc-200 bg-white'
BOX = 'rounded-xl border border-zinc-200 p-4'
CONTROL = 'rounded-lg border px-3 py-2 text-sm'


def badge(text, tone='zinc'):
    tones = {'zinc': 'bg-zinc-100 text-zinc-600', 'green': 'bg-emerald-50 text-emerald-700', 'blue': 'bg-blue-50 text-blue-700',
             'amber': 'bg-amber-50 text-amber-700', 'red': 'bg-red-50 text-red-700'}
    return f'<span class="inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold {tones[tone]}">{text}</span>'


def btn(text, primary=False):
    style = 'border-[#E9292F] bg-[#E9292F] text-white' if primary else 'border-zinc-200 bg-white text-zinc-800'
    return f'<button class="{CONTROL} font-semibold {style}">{text}</button>'


def card(title, body, right=''):
    head = f'<div class="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-100 px-6 py-4"><h3 class="font-bold text-base">{title}</h3><div>{right}</div></div>' if title else ''
    return f'<section class="{PANEL} shadow-sm">{head}<div class="p-6 flex flex-col gap-4">{body}</div></section>'


def icon(path):
    return f'<svg class="h-4 w-4 shrink-0 text-zinc-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{path}</svg>'


ICONS = {'select': icon('<path d="M6 9l6 6 6-6"/>'), 'search': icon('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>'),
         'date': icon('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>'),
         'file': icon('<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>'), 'input': '', 'read only': ''}
SELECTS = ('What to open', 'Goal', 'Focus Area', 'Cycle type', 'User type', 'Status', 'Step', 'Calibration session', 'Project or team for rating split', 'What to delete', 'Job title', 'Project or team', 'Roles and responsibilities', 'Progress')
DATES = ('Start date', 'End date', 'Date of joining', 'Review period', 'Goal setting dates')
READ_ONLY = ('Name', 'Role', 'Date', 'Done on (by employee)', 'Closed on (by you)', 'Employee signature', 'Manager signature', 'Manager sign-off')


def control_kind(label, value):
    if label in READ_ONLY or (label == 'Manager' and value == 'Kavita Rao'):
        return 'read only'
    if value == 'Choose file':
        return 'file'
    if label in DATES:
        return 'date'
    if label == 'Step 1':
        return 'input'
    if label in SELECTS:
        return 'select'
    if 'type to search' in label or value.startswith('Type') or label.startswith('Search') or label in ('Whose record', 'Which one', 'About whom', 'Ask these people', 'Manager'):
        return 'search'
    return 'input'


REQUIRED = ('Goal title', 'Focus Area', 'Description', 'Start date', 'End date', 'Goal', 'Reason', 'Employee ID', 'Full name', 'Work email', 'User type',
            'Cycle name', 'Cycle type', 'Review period', 'Goal setting dates', 'Session name', 'About whom', 'Ask these people', 'Comment',
            'Increment %', 'Improvement Plan Goal', 'Success Criteria', 'Step 1', 'Reason to close', 'What to open', 'Whose record', 'What to delete', 'Which one', 'Comma Separated Values (CSV) file')
LABELS = {'Performance Measure': 'Performance Measure (optional)', 'Comment': 'Comment *'}


def field(label, value='', hint=False):
    k = control_kind(label, value)
    shown = label + ' *' if (label in REQUIRED or label in ('Employee acknowledgement', 'Years used', 'New project or team') or value.startswith('Skill (')) and k != 'read only' else LABELS.get(label, label)
    colour = 'text-zinc-400' if hint else 'text-zinc-900'
    fill = 'bg-zinc-100 border-zinc-100' if k == 'read only' else 'bg-white border-zinc-300'
    return f'<label class="flex flex-col gap-2 text-sm font-semibold">{shown}<span data-kind="{k}" data-label="{label}" class="flex items-center justify-between gap-2 {CONTROL} font-normal {fill} {colour}"><span>{value or "&nbsp;"}</span>{ICONS[k]}</span></label>'


def grid(items, cols, m):
    return f'<div class="grid grid-cols-1 gap-4 lg:grid-cols-{cols}">{"".join(items)}</div>'


def stats(pairs, m):
    cells = ''.join(f'<div class="{PANEL} min-w-[150px] flex-1 p-4"><div class="text-xs uppercase tracking-wider font-semibold text-zinc-500">{k}</div><div class="mt-2 text-2xl font-bold">{v}</div></div>' for k, v in pairs)
    return f'<div class="flex flex-wrap gap-4">{cells}</div>'


def table(heads, rows, m):
    # Wide tables stay as stacked rows until the screen can really hold the columns.
    at = 'xl' if len(heads) >= 7 else 'md'
    th = ''.join(f'<th class="py-2 pr-4 text-left text-xs uppercase tracking-wider text-zinc-500">{h}</th>' for h in heads)
    tr = ''.join(f'<tr class="flex flex-col gap-2 {BOX} {at}:table-row {at}:rounded-none {at}:border-0 {at}:border-t {at}:border-zinc-100">' + ''.join(
        f'<td class="flex justify-between gap-4 align-middle {at}:table-cell {at}:py-3 {at}:pr-4"><span class="text-zinc-500 {at}:hidden">{h}</span><span class="text-right font-medium {at}:text-left {at}:font-normal">{c}</span></td>' for h, c in zip(heads, r)) + '</tr>' for r in rows)
    return f'<table class="block w-full text-sm {at}:table"><thead class="hidden {at}:table-header-group"><tr>{th}</tr></thead><tbody class="flex flex-col gap-2 {at}:table-row-group">{tr}</tbody></table>'


def tabs(items, active=0):
    box = 'flex flex-col self-stretch sm:flex-row sm:self-start' if sum(map(len, items)) > 36 else 'flex self-start'
    return f'<div class="{box} gap-1 rounded-xl bg-zinc-100 p-1">' + ''.join(
        f'<span class="rounded-lg px-4 py-2 text-sm font-semibold {"bg-white shadow-sm" if i == active else "text-zinc-500"}">{t}</span>' for i, t in enumerate(items)) + '</div>'


def note(text):
    return f'<div class="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">{text}</div>'


def page(active, role, user, title, sub, body, m, actions=''):
    header_badges = f'<span data-kind="select" data-label="Appraisal cycle (header)" class="inline-flex items-center gap-2 {CONTROL} border-zinc-300 bg-white font-semibold">FY 2026-27 (Active){ICONS["select"]}</span>' + badge('User type: ' + role, 'red')
    bell = f'<span class="{CONTROL} border-zinc-200">🔔 2</span>'
    heading = f'<div class="flex flex-wrap items-start justify-between gap-4"><div><h1 class="text-2xl font-semibold">{title}</h1><p class="mt-1 text-sm text-zinc-500">{sub}</p></div><div class="flex gap-2">{actions}</div></div>'
    if ' *<span data-kind' in body:
        body = '<p class="-mb-2 text-xs text-zinc-500">* required</p>' + body
    content = f'<main class="flex flex-col gap-6 p-4 lg:p-8">{heading}{body}</main>'
    nav = ''
    for group, items in GROUPS:
        links = ''.join(f'<div class="mx-3 rounded-lg px-4 py-2 text-sm font-semibold {"border-l-[3px] border-[#E9292F] bg-[#27272A] text-white" if i == active else "text-zinc-300"}">{i}</div>' for i in items if i in MENU[role])
        if links:
            nav += f'<div class="mt-4 mb-2 px-6 text-xs uppercase tracking-[.16em] font-semibold text-zinc-500">{group}</div>{links}'
    side = f'<aside class="hidden w-[248px] shrink-0 bg-[#18181B] lg:block"><div class="m-4 flex flex-col gap-2 rounded-xl bg-white px-4 py-3"><img src="{LOGO}" alt="AndorTech" class="h-4 w-auto self-start"><div class="text-xs tracking-[.16em] font-semibold text-zinc-500">PEOPLEPULSE</div></div>{nav}</aside>'
    sign_out = '↪<span class="hidden sm:inline">&nbsp;Sign out</span>'
    top = (f'<header class="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-white px-4 py-3 lg:px-8">'
           f'<div class="flex items-center gap-4"><span class="text-xl lg:hidden">☰</span><img src="{LOGO}" alt="AndorTech" class="h-4 lg:hidden"><span class="hidden font-bold lg:inline">{active}</span></div>'
           f'<div class="order-last flex w-full flex-wrap items-center gap-2 lg:order-none lg:mr-auto lg:w-auto">{header_badges}</div>'
           f'<div class="flex items-center gap-4 text-sm text-zinc-600">{bell}<span class="hidden sm:inline">{user}</span>{btn(sign_out)}</div></header>')
    inner = side + f'<div class="flex-1 min-w-0">{top}{content}</div>'
    return ('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="https://cdn.tailwindcss.com"></script>'
            '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700&display=swap">'
            "<style>body,button{font-family:Inter,system-ui,sans-serif}h1,h3{font-family:'Plus Jakarta Sans',Inter,sans-serif}</style></head>"
            f'<body class="bg-[#F4F5F7] text-[#09090B]"><div class="flex min-h-screen">{inner}</div></body></html>')


def row(*buttons):
    return '<div class="flex flex-wrap justify-end gap-2">' + ''.join(buttons) + '</div>'


def my_goals(m):
    goals = [('Ship releases on schedule', 'Objective', 'Plan each sprint so that releases reach the client on the agreed date.', 'Closed', 'green'),
             ('Mentor two junior developers', 'Personal development', 'Weekly pairing and code review for two new joiners.', 'In progress', 'blue'),
             ('Automate the regression checks', 'Innovative', 'Replace the manual smoke checklist with automated tests.', 'Not started', 'zinc')]
    rows = [[f'<b>{g}</b><div class="text-zinc-500">{d}</div>', c, pm, sd, ed, badge(s, t), done, closed, 'After final rating', '—' if s == 'Closed' else btn('Move to ' + ('Completed' if s == 'In progress' else 'In progress'))] for (g, c, d, s, t), pm, sd, ed, done, closed in zip(goals, ['All releases on the agreed date', 'Two sessions a month', 'Smoke checks automated'], ['01 Apr 2026', '01 May 2026', '01 Jun 2026'], ['30 Sep 2026', '31 Dec 2026', '31 Mar 2027'], ['25 Sep 2026', '—', '—'], ['30 Sep 2026', '—', '—'])]
    body = (stats([('Goals', '3'), ('Approved', '3'), ('In progress', '1'), ('Completed', '1 of 3')], m)
            + note('Goals are locked after your manager approves them. To change a goal, send an edit request with a reason.')
            + card('Results', table(['Goal', 'Focus Area', 'Performance Measure', 'Start', 'End', 'Progress', 'Done on', 'Closed on', 'Manager rating', 'Change'], rows, m) + '<p class="text-xs text-zinc-500">Progress only moves forward: Not started → In progress → Completed (you) → Closed (your manager). Your manager rates a goal in Team goals or Manager Reviews; you see it after the final rating.</p>')
            + card('Add a goal', '<p class="text-xs text-zinc-500">3 of 50 goals used. A goal can be edited until your manager approves it. No new goals after you submit your self-appraisal.</p>' + field('Goal title', 'Goal title (e.g., Improve platform reliability)', True)
                   + field('Focus Area', 'Objective · Behaviour · Innovative · Personal development', True)
                   + field('Description', 'Describe the goal and why it matters...', True)
                   + field('Performance Measure', 'Performance measure (e.g., 99.9% uptime)', True)
                   + grid([field('Start date', 'Select date', True), field('End date', 'Select date', True)], 2, m) + row(btn('Add goal', True))))
    body += (card('Ask to change an approved goal', grid([field('Goal', 'Choose a goal', True), field('Reason', 'Why should this goal change?', True)], 2, m) + row(btn('Send edit request', True)))
             + card('Before approval: draft or sent back', note('↩ <b>Kavita Rao asked for changes:</b> “Add a number to the performance measure.”') + field('Goal title', 'Ship releases on schedule') + field('Focus Area', 'Objective') + field('Description', 'Plan each sprint so that releases reach the client on the agreed date.') + field('Performance Measure', 'All releases on the agreed date') + grid([field('Start date', '01 Apr 2026'), field('End date', '30 Sep 2026')], 2, m) + row(btn('Remove goal'), btn('Add another goal'), btn('Save draft'), btn('Submit for approval', True))))
    return page('Goal Setting', 'Employee', 'Aarav Mehta', 'Goal Setting', 'FY 2026-27 · Approved by Kavita Rao', body, m)



def team(m):
    rows = [['<b>Sneha Iyer</b>', 'Software Engineer', '12 Jan 2026', badge('Submitted', 'blue')],
            ['<b>Priya Nair</b>', 'QA Engineer', '03 Jul 2023', badge('Approved', 'green')],
            ['<b>Aarav Mehta</b>', 'Senior Software Engineer', '05 Mar 2022', badge('Approved', 'green')],
            ['<b>Arjun Das</b>', 'Software Engineer', '18 Aug 2024', badge('Approved', 'green')],
            ['<b>Rohan Verma</b>', 'UI Lead', '09 Feb 2021', badge('Approved', 'green')]]
    goal = lambda t, c, d: f'<div class="{BOX} bg-zinc-50"><div class="flex flex-wrap justify-between gap-2"><b class="text-sm">{t}</b>{badge(c)}</div><p class="mt-1 text-sm text-zinc-500">{d}</p><p class="mt-1 text-xs text-zinc-500">Start 01 Apr 2026 · End 30 Sep 2026</p></div>'
    body = (tabs(['Direct reports (5)', 'Whole team']) + stats([('Waiting for you', '1'), ('Approved', '4')], m)
            + card('Filter by skill', grid([field('Skill', 'Type a skill, e.g. React', True), field('Minimum years', 'Any', True), '<div class="flex flex-col gap-2"><span class="text-sm font-semibold">Minimum rating</span>' + rating_picker(2) + '</div>'], 3, m) + '<p class="text-xs text-zinc-500">5 of 5 people match. The list below shows only matching people.</p>' + row(btn('Clear filter')))
            + grid([card('Direct reports', table(['Name', 'Job title', 'Date of joining', 'Status'], rows, m)),
                    card('Review goals — Sneha Iyer', goal('Ship releases on schedule', 'Objective', 'Releases reach the client on the agreed date.')
                         + goal('Mentor two junior developers', 'Personal development', 'Weekly pairing and code review.')
                         + field('Comment', 'Required when you request changes', True) + '<p class="text-xs text-zinc-500">You rate a goal after it is approved.</p>'
                         + f'<div class="flex justify-end gap-2">{btn("Request changes")}{btn("Approve all", True)}</div>', badge('Submitted', 'blue'))], 2, m)
            + card('Review goals — Arjun Das', goal('Automate the regression checks', 'Innovative', 'Added after the goals were approved.')
                   + f'<div class="flex flex-col gap-4 {BOX}"><b class="text-sm">Ship the client onboarding screens</b>' + grid([field('Start date', '01 Apr 2026'), field('End date', '30 Sep 2026'), field('Done on (by employee)', '25 Sep 2026'), field('Closed on (by you)', 'Not closed yet', True)], 2, m) + field('Progress', 'Completed') + '<p class="text-xs text-zinc-500">As manager you can set any status at any time.</p>' + row(btn('Mark closed')) + '<div class="text-sm font-semibold">Manager rating</div>' + rating_picker(3) + '<p class="text-xs text-zinc-500">This rating is filled into Manager Reviews. You can change it there.</p>' + row(btn('Save')) + '</div>'
                   + note('<b>Goal edit request</b> · “Project scope changed.” <span class="ml-2 inline-flex gap-2">' + btn('Reject') + btn('Approve edit', True) + '</span>')
                   + note('<b>New goal:</b> waiting for your approval <span class="ml-2 inline-flex">' + btn('Approve goal') + '</span>'), badge('Approved', 'green')))
    body += card('Whole team tab', '<p class="text-xs text-zinc-500">Everyone under you, including people who report to your direct reports. You can view people who are not your direct reports, but not approve their goals.</p>'
                 + table(['Name', 'Job title', 'Reports to', 'Status'], [[r[0], r[1], 'You', r[3]] for r in rows] + [['<b>Nikhil Jain</b>', 'UI Developer', 'Rohan Verma', badge('Approved', 'green')]], m))
    body += (card('Skills — Sneha Iyer', '<div class="flex flex-wrap gap-2">' + badge('React · 5 years') + badge('SQL · 3 years') + badge('Testing · 2 years') + '</div>'))
    return page('Goal Setting', 'Manager', 'Kavita Rao', 'Team Goals', 'Review and approve your team’s goals.', tabs(['My goals', 'Team goals'], 1) + body, m)


def people(m):
    rows = [['EMP-001', '<b>Anita Desai</b>', 'Director', 'Leadership', '—', 'Admin', btn('Edit')],
            ['EMP-003', '<b>Kavita Rao</b>', 'Engineering Manager', 'Atlas-ODC', 'Anita Desai', 'Manager', btn('Edit')],
            ['EMP-004', '<b>Aarav Mehta</b>', 'Senior Software Engineer', 'Atlas-ODC', 'Kavita Rao', 'Employee', btn('Edit')]]
    body = (tabs(['People', 'Review cycles', 'Competencies']) + '<p class="text-xs text-zinc-500">Design note: the content of every tab is shown below, one under another.</p>'
            + card('People', field('Search people', 'Search by name', True) + table(['Employee ID', 'Name', 'Job title', 'Project or team', 'Manager', 'User type', ''], rows, m), f'<div class="flex gap-2">{btn("Import CSV")}{btn("+ Add person", True)}</div>')
            + card('Add person', grid([field('Employee ID'), field('Full name'), field('Work email', 'name@company.com', True), field('Job title', 'Choose or add new', True),
                                      field('Project or team', 'Choose or add new', True), field('Manager', 'Type a name...', True), field('Date of joining', 'Select date', True),
                                      field('Roles and responsibilities', 'Choose or add new', True), field('User type', 'Employee')], 3, m)
                   + field('Key responsibilities (one per line)') + '<label class="text-sm"><input type="checkbox" checked> This person is active</label>' + row(btn('Cancel'), btn('Save person', True)))
            + card('New review cycle', grid([field('Cycle name', 'FY 2026-27 Final-year'), field('Cycle type', 'Mid-year or Final-year'), field('Review period', '01 Oct 2026 – 31 Mar 2027'), field('Goal setting dates', '01 Oct 2026 – 31 Oct 2026'), field('Increment budget (average % per person)', '8')], 2, m) + '<p class="text-xs text-zinc-500">Each person can have 0 to 50 goals.</p>' + row(btn('Save cycle', True)))
            + card('Review cycles', table(['Cycle', 'Status', ''], [['FY 2026-27 Mid-year', badge('Active', 'green'), row(btn('Edit'), btn('Close'))], ['FY 2026-27 Final-year', badge('Draft'), row(btn('Edit'), btn('Activate', True), btn('Delete'))], ['FY 2025-26 Final-year', badge('Closed'), row(btn('Reopen'))]], m) + field('Reason (needed to reopen or delete)'))
            + card('Competencies', ''.join(field(f'Competency {i + 1}', c) for i, c in enumerate(COMPETENCIES)) + row(btn('Add competency'), btn('Remove'), btn('Save competencies', True)))
            + card('Project or team list', table(['Name', ''], [['Atlas-ODC', btn('Delete')], ['Beacon', btn('Delete')]], m) + field('New project or team', 'Name', True) + row(btn('Add', True)))
            + card('Admin: view and change anything', '<p class="text-xs text-zinc-500">Admin can see and change every record of every person, except their own. Every change is recorded with a reason.</p>'
                   + grid([field('What to open', 'Goal, self-appraisal, manager review, rating, feedback, development plan, increment or improvement plan', True), field('Whose record', 'Type to search...', True)], 2, m) + row(btn('Open', True)))
            + card('Admin: delete and restore', grid([field('What to delete', 'Person, cycle, goal, review, rating, feedback, development plan, pay or improvement plan', True), field('Which one', 'Type to search...', True)], 2, m) + field('Reason *', 'Every change is recorded with a reason', True) + row(btn('Delete'))
                   + table(['Deleted item', 'By', 'Reason', ''], [['Goal · Update the old wiki', 'Anita Desai', 'Added twice', btn('Restore')]], m))
            + card('Import people', field('Comma Separated Values (CSV) file', 'Choose file', True) + row(btn('Check file'), btn('Import', True))))
    return page('Admin', 'Admin', 'Anita Desai', 'Admin', 'People, review cycles and competencies.', body, m)


def stars(v, size='text-base'):
    """Read-only rating: five stars filled up to v (decimals fill part of a star)."""
    if v is None:
        return '—'
    return (f'<span class="relative inline-block whitespace-nowrap {size} leading-none tracking-wide text-zinc-300">★★★★★'
            f'<span class="absolute left-0 top-0 overflow-hidden text-[#E9292F]" style="width:{v * 20}%">★★★★★</span></span>')


def score(v):
    return f'<span class="inline-flex items-center gap-2">{stars(float(v))}<span class="text-xs text-zinc-500">{v}</span></span>'


def rating_picker(chosen=None):
    text = SCALE[chosen] if chosen is not None else 'Select rating (required)'
    lit = -1 if chosen is None else chosen
    picks = ''.join(f'<span class="text-2xl leading-none {"text-[#E9292F]" if i <= lit else "text-zinc-300"}">★</span>' for i in range(5))
    return f'<div class="flex flex-wrap items-center gap-4"><span class="inline-flex gap-1">{picks}</span><span class="text-xs text-zinc-500">{text}</span></div>'


def self_review(m):
    goal = lambda t, c, n, i: card(t, f'<div class="text-sm font-semibold">Self rating</div>{rating_picker(i)}' + field('What did you achieve?', n), badge(c))
    comps = ''.join(f'<div class="flex flex-col gap-2 border-b border-zinc-100 pb-3"><span class="text-sm font-semibold">{c}</span>{rating_picker(3 if n < 6 else 2)}</div>' for n, c in enumerate(COMPETENCIES))
    body = (card('Your final rating', '<p class="text-sm text-zinc-500">Not shared yet. Your overall rating and your manager’s comments appear here after calibration.</p>')
            + note('↩ <b>When sent back — by Kavita Rao:</b> “Add the release dates to your first goal.” Update it and submit again.')
            + stats([('Goals rated', '3 of 3'), ('Competencies rated', '9 of 9'), ('Status', 'Not submitted yet')], m)
            + goal('Ship releases on schedule', 'Objective', 'All four releases reached the client on the agreed date.', 3)
            + goal('Mentor two junior developers', 'Personal development', 'Weekly pairing sessions since May.', 2)
            + goal('Automate the regression checks', 'Innovative', 'Smoke checks are not automated yet.', 1)
            + card('Competencies', comps)
            + card('Your increment and promotion (after final approval)', '<p class="text-sm text-zinc-500">Nothing to show yet. It appears here after the final approval.</p>'))
    return page('Self-Appraisal', 'Employee', 'Aarav Mehta', 'Self-Appraisal', 'FY 2026-27 · rate yourself from 1 to 5.', tabs(['My self-appraisal', 'Full review form']) + body, m, btn('Save draft') + btn('Submit self-appraisal', True))


def form_body(m, manager, submit=''):
    info = grid([f'<div><div class="text-xs uppercase tracking-wider text-zinc-500">{k}</div><div class="mt-1 text-sm font-semibold">{v}</div></div>' for k, v in
                 [('Employee name and ID', 'Aarav Mehta · EMP-004'), ('Job title', 'Senior Software Engineer'), ('Project or team', 'Atlas-ODC'), ('Manager', 'Kavita Rao'), ('Review period', 'Apr – Sep 2026'), ('Date of review', '05 Oct 2026')]], 3, m)
    goals = ('<p class="text-xs text-zinc-500">Manager ratings given in Team goals are already filled in.</p>' if manager else '') + table(['Goal', 'Focus Area', 'Progress', 'Self rating', 'Manager rating'],
                  [['Ship releases on schedule', 'Objective', badge('Closed', 'green'), stars(4), rating_picker(3)],
                   ['Mentor two junior developers', 'Personal development', badge('In progress', 'blue'), stars(3), rating_picker()],
                   ['Automate the regression checks', 'Innovative', badge('Not started'), stars(2), rating_picker()]], m)
    comps = table(['Competency', 'Self rating', 'Manager rating'], [[c, stars(4 if n < 6 else 3), rating_picker()] for n, c in enumerate(COMPETENCIES)], m)
    resp = '<ul class="list-disc pl-5 text-sm text-zinc-600"><li>Lead UI design and architecture reviews</li><li>Mentor junior developers</li></ul>'
    return (card('Employee Information', info) + card('1. Key Responsibilities & Goals', resp + goals + field('Goal comments', 'Your comments on these goals', True)) + card('2. Performance Competencies', comps)
            + card('3. Strengths', field('', 'What was done especially well?', True)) + card('4. Areas for Improvement', field('', 'Where is there room to grow?', True))
            + card('5. Professional Development Plan', field('', 'Next steps for growth', True))
            + card('6. Overall Performance Rating', f'<p class="text-sm text-zinc-500">Suggested from the score: {stars(4)}. The manager can change it.</p>' + rating_picker(3) + field('Overall comments'))
            + submit + card('Sign-off', grid([field('Employee signature', 'Not signed yet', True), field('Manager signature', 'Not signed yet', True)], 2, m)
                   + row(btn('Sign as employee'), btn('Sign as manager', True)) + '<p class="text-xs text-zinc-500">The employee signs first, only after calibration; then the manager. Each signs once, with the date, and sees only their own button.</p>'))


def review_form(m):
    note_ = note('Manager ratings and comments are shown to the employee only after calibration.')
    return page('Manager Reviews', 'Manager', 'Kavita Rao', 'Employee Performance Review Form', 'FY 2026-27 · Aarav Mehta', tabs(['Team reviews', 'Review form'], 1) + field('Whose form (type to search)', 'Aarav Mehta') + note_ + form_body(m, True), m, btn('Print'))


def manager_reviews(m):
    team_ = card('My team', field('Search people', 'Search your team...', True) + table(['Name', 'Status'], [['<b>Aarav Mehta</b>', badge('Waiting for you', 'red')], ['Arjun Das', badge('Self-appraisal not submitted', 'amber') + ' <span class="ml-2 inline-block">' + btn('Review without it') + '</span>'], ['Rohan Verma', badge('Done', 'green')], ['Priya Nair', badge('Done', 'green')], ['Sneha Iyer', badge('Goals not approved yet')]], m))
    edit = note('<b>Goal edit request</b> · “Project scope changed, client release moved.” ' + f'<span class="ml-2 inline-flex gap-2">{btn("Reject")}{btn("Approve edit", True)}</span>')
    senior = card('7. Second-level review (Senior Manager)', note('This section appears when a senior manager opens a person from “Second-level reviews waiting for you”. Only the senior manager sees this section. Direct manager first, then the senior manager (second level). You see the manager’s ratings and comments above and can change the ratings.') + field('Senior manager private note *', 'Required. Hidden from the employee and the manager.', True) + field('Reason to send back', 'Required only when sending back', True) + '<div class="flex flex-wrap gap-2">' + btn('Send back to manager') + btn('Submit senior review', True) + '</div>')
    fb = card('360 feedback about Aarav Mehta', stats([('People replied', '4'), ('Average rating', score('4.0'))], m)
              + table(['From', 'Rating', 'Comment'], [['Rohan Verma', stars(4), 'Reliable on releases'], ['Meera Iyer', stars(5), 'Helps new joiners'], ['Neha Joshi', stars(3), 'Share plans earlier'], ['Arjun Das', stars(4), 'Good code reviews']], m), badge('Hidden from the employee', 'red'))
    back = card('Send back to Aarav Mehta', field('Reason', 'What should the employee change in the self-appraisal?', True) + '<div>' + btn('Send back to employee') + '</div>')
    returned = note('↩ <b>When sent back — by Anita Desai (Admin):</b> “Check the rating of the second goal.” Update it and submit again.')
    skip = card('Review without self-appraisal — Arjun Das', field('Reason *', 'Why is there no self-appraisal?', True) + row(btn('Cancel'), btn('Start review', True)))
    queue = card('Second-level reviews waiting for you', '<p class="text-xs text-zinc-500">People whose manager reports to you. Shown only when you are their senior manager.</p>' + table(['Name', 'Direct manager', 'Manager review', ''], [['<b>Nikhil Jain</b>', 'Rohan Verma', badge('Submitted', 'blue'), btn('Open')]], m))
    submit = row(btn('Save draft'), btn('Submit manager review', True))
    return page('Manager Reviews', 'Manager', 'Kavita Rao', 'Manager Reviews', 'Rate your team on the company review form. Ratings start empty and are required.', tabs(['Team reviews', 'Review form']) + team_ + queue + skip + returned + edit + fb + form_body(m, True, submit) + back + senior, m)


def feedback(m):
    spread = ''.join(f'<div class="flex items-center gap-4 text-sm"><span class="w-28 shrink-0">{stars(SCALE.index(s) + 1)}</span><span class="h-2 rounded bg-[#E9292F]" style="width:{w}px"></span><span>{n}</span></div>' for s, w, n in zip(SCALE, [4, 4, 45, 90, 45], [0, 0, 1, 2, 1]))
    req = card('Request feedback', field('About whom', 'Type a name from your team...', True) + field('Ask these people', 'Anyone in the company', True) + field('Note to providers (optional)', 'Context or areas to focus on', True) + '<div>' + btn('Send request', True) + '</div>')
    sent = card('Requests you have sent', table(['About', 'Asked', 'Status', 'Rating', 'Comment'], [['Aarav Mehta', 'Rohan Verma', badge('Submitted', 'blue'), stars(4), 'Reliable on releases'], ['Aarav Mehta', 'Meera Iyer', badge('Submitted', 'blue'), stars(5), 'Helps new joiners'], ['Aarav Mehta', 'Neha Joshi', badge('Submitted', 'blue'), stars(3), 'Share plans earlier'], ['Aarav Mehta', 'Arjun Das', badge('Submitted', 'blue'), stars(4), 'Good code reviews'], ['Aarav Mehta', 'Sneha Iyer', badge('Pending', 'amber'), '—', '—']], m))
    body = (note('Feedback is visible only to the employee’s manager, that manager’s manager and Admin. The employee never sees it.')
            + stats([('People have replied', '4'), ('Average rating', score('4.0'))], m)
            + grid([req, card('How the ratings are spread', spread)], 2, m) + sent
            + card('Feedback asked of you', table(['About', 'Asked by', ''], [['Priya Nair', 'Meera Iyer', btn('Give feedback')]], m))
            + card('Give feedback on Priya Nair', rating_picker() + field('Comment', 'What went well, what can improve?', True) + row(btn('Submit feedback', True))))
    return page('360 Degree Feedback', 'Manager', 'Kavita Rao', '360 Degree Feedback', 'Ask anyone for feedback about people in your team.', body, m)


def feedback_me(m):
    body = (note('You only see feedback requests sent to you. Feedback written about you is never shown to you.')
            + card('Feedback asked of you', table(['About', 'Asked by', ''], [['Priya Nair', 'Meera Iyer', btn('Give feedback')]], m))
            + card('Give feedback on Priya Nair', rating_picker() + field('Comment', 'What went well, what can improve?', True) + row(btn('Submit feedback', True))))
    return page('360 Degree Feedback', 'Employee', 'Aarav Mehta', '360 Degree Feedback', 'Give feedback when someone asks you.', body, m)


def calibration(m):
    bars = ''.join(f'<div class="flex flex-col items-center gap-2"><div class="flex h-40 items-end"><div class="w-8 rounded-t bg-[#E9292F]" style="height:{h}px"></div></div>{stars(i + 1, "text-xs")}<span class="text-xs text-zinc-500">{p}</span></div>' for i, (h, p) in enumerate([(6, '0%'), (30, '10%'), (130, '45%'), (90, '30%'), (45, '15%')]))
    rows = [['<b>Priya Nair</b>', score('4.6'), score('4.4'), rating_picker(4), field('', 'Reason to change or send back *', True), badge('Finalized', 'green'), '—'],
            ['<b>Rohan Verma</b>', score('3.8'), score('4.0'), rating_picker(3), field('', 'Reason to change or send back *', True), badge('Pending', 'amber'), row(btn('Save'), btn('Send back'), btn('Finalize', True))]]
    body = (field('Calibration session', 'Engineering calibration · FY 2026-27')
            + card('New calibration session', field('Session name', 'e.g., Engineering calibration', True) + row(btn('Create session', True)))
            + card('Rating Distribution', f'<div class="flex justify-around">{bars}</div>')
            + card('Review Calibration Roster', field('Search people', 'Search by name', True) + table(['Employee', 'Manager score', '360 average', 'Calibrated rating', 'Reason', 'Status', 'Actions'], rows, m))
            + card('History — Priya Nair', table(['Date', 'By', 'Change', 'Reason'], [['12 Dec 2026', 'Anita Desai', stars(4) + ' → ' + stars(5), 'Led the release automation']], m)))
    return page('Rating & Calibration', 'Admin', 'Anita Desai', 'Performance Rating & Calibration', 'Compare ratings across the team before they are shared.', body, m)


def compensation(m):
    steps = tabs(['1. Manager recommends', '2. Senior manager approves', '3. Final approval'], 1)
    rows = [['<b>Priya Nair</b>', score('5.0'), '11%', 'QA Lead', 'Led the release automation.', badge('Waiting for final approval', 'amber'), f'{btn("Approve")} {btn("Reject")}'],
            ['<b>Meera Iyer</b>', score('4.2'), '8%', '—', 'Delivered all releases on time.', badge('Waiting for senior manager', 'blue'), f'{btn("Approve")} {btn("Reject")}'],
            ['<b>Vikram Menon</b>', score('3.8'), '14%', '—', 'Rejected: above the team budget.', badge('Rejected', 'red'), btn('Recommend again')]]
    body = (stats([('Average increment recommended', '9.5%'), ('Promotions', '1')], m) + steps
            + card('Recommend increment', field('Employee (type to search)', 'Neha Joshi') + '<p class="text-xs text-zinc-500">Only people with a calibrated (final) rating can be picked.</p>' + grid([field('Increment %', 'e.g., 10', True), field('New job title (only for promotion)', 'Optional', True)], 2, m) + '<label class="text-sm"><input type="checkbox"> Recommend promotion</label>' + field('Reason *', 'Why this increment?', True) + row(btn('Save recommendation', True)))
            + card('Recommendations', field('Search people', 'Search by name', True) + table(['Employee', 'Rating', 'Increment', 'Promotion', 'Rationale', 'Stage', ''], rows, m) + field('Reason (required to approve or reject)')))
    return page('Increment & Promotion', 'Admin', 'Anita Desai', 'Increment & Promotion', 'Recommend and approve increments and promotions.', body, m)


def pip(m):
    steps = tabs(['Created', 'Admin approval', 'Employee acknowledgement', 'In progress', 'Closed'], 3)
    miles = ('<p class="text-sm"><b>Improvement Plan Goal:</b> Close defects on time</p><p class="text-sm"><b>Success Criteria:</b> All priority defects fixed within 3 days</p>') + table(['Step', 'Start', 'End', 'Status'], [['Triage defects daily', '01 Nov 2026', '15 Nov 2026', badge('Completed', 'green')], ['Daily status updates', '16 Nov 2026', '31 Dec 2026', badge('In Progress', 'blue')], ['Two peer code reviews a week', '01 Jan 2027', '28 Feb 2027', badge('Pending')]], m)
    checks = table(['Date', 'Note'], [['10 Dec 2026', 'Defect turnaround improved; keep the daily update going.'], ['03 Dec 2026', 'Agreed review partners for each week.']], m)
    body = (field('Select Improvement Plan employee (type to search)', 'Arjun Das') + steps + card('Steps', miles, badge('Confidential', 'red'))
            + card('Coaching Check-Ins', checks + field('', 'Record progress, support provided, blockers, and next steps.', True), btn('Log Check-In', True))
            + card('New Improvement Plan', grid([field('Improvement Plan Goal', 'What must improve?', True), field('Success Criteria', 'How will we know?', True)], 2, m) + grid([field('Step 1', 'What to do', True), field('Start date', 'Select date', True), field('End date', 'Select date', True)], 3, m) + row(btn('Add step'), btn('Create plan', True)))
            + card('Earlier step: Admin approval', '<p class="text-sm text-zinc-500">Design note: only an Admin sees this button.</p>' + row(btn('Admin: approve plan', True)))
            + card('Employee view', '<p class="text-sm text-zinc-500">The employee sees only their own plan: goal, success criteria, steps and check-ins, with no editing, and confirms it here. Without a reply it counts as acknowledged 48 hours after approval.</p>' + field('Employee acknowledgement', 'I have read this plan', True) + row(btn('Acknowledge', True)))
            + card('Update and close', grid([field('Step', 'Daily status updates'), field('Status', 'Completed')], 2, m) + row(btn('Save status')) + field('Reason to close', 'Required', True) + row(btn('Cancel plan'), btn('Complete plan', True))))
    return page('Performance Improvement Plan (PIP)', 'Manager', 'Kavita Rao', 'Performance Improvement Plan (PIP)', 'A private, time-bound plan to help someone improve.', body, m)


def analytics(m):
    bar = lambda k, p: f'<div class="text-sm"><div class="flex justify-between"><span>{k}</span><b>{p}%</b></div><div class="mt-1 h-2 rounded bg-zinc-100"><div class="h-2 rounded bg-[#E9292F]" style="width:{p}%"></div></div></div>'
    split = table(['Project or team'] + [stars(n, 'text-xs') for n in range(1, 6)], [['Atlas-ODC', '0', '2', '12', '8', '2'], ['Beacon', '0', '1', '8', '5', '2'], ['Orbit', '—', '—', '—', '—', '—']], m) + '<p class="text-xs text-zinc-500">Orbit is hidden: fewer than 3 people rated.</p>'
    body = (stats([('Cycle progress', '72%'), ('Goal plans approved or locked', '144 / 200'), ('Used of 8% increment budget', '64%'), ('Improvement plans completed', '3 of 4')], m)
            + grid([card('Goals by stage', bar('Draft', 8) + bar('Submitted', 14) + bar('Changes requested', 6) + bar('Approved', 72)),
                    card('Progress by project or team', bar('Atlas-ODC', 80) + bar('Beacon', 72) + bar('Orbit', 64))], 2, m)
            + card('Final rating split', field('Project or team for rating split', 'All projects and teams') + split)
            + card('Who is waiting on what', stats([('Goals approved', '144 of 200'), ('Self-appraisal', '120 of 200'), ('Manager review', '90 of 200'), ('Final rating', '40 of 200')], m) + field('Search by name, ID or manager', 'Search', True) + table(['Employee', 'Project', 'Manager', 'Waiting on'], [['Aarav Mehta', 'Atlas-ODC', 'Kavita Rao', badge('Manager review', 'amber')]], m), btn('⤓ Download list'))
            + card('How you rate compared with other managers', table(['Manager', 'Reviews', 'Average rating'], [['Kavita Rao', '8', score('3.6')], ['All managers', '90', score('3.4')]], m)))
    return page('Human Resources (HR) Dashboard', 'Admin', 'Anita Desai', 'Human Resources (HR) Dashboard', 'Progress and rating patterns for this cycle.', body, m, btn('⤓ Export Report', True))


def idp(m):
    two = lambda a, av, b, bv: grid([field(a, av), field(b, bv)], 2, m)
    body = (card('', grid([field('Name', 'Aarav Mehta'), field('Role', 'Senior Software Engineer'), field('Manager', 'Kavita Rao'), field('Date', '10 Dec 2026')], 4, m) + '<div>' + badge('Submitted', 'blue') + '</div>')
            + card('Your competency ratings', table(['Competency', 'Self rating', 'Manager rating'], [[c, stars(4 if n < 6 else 3), 'After final rating'] for n, c in enumerate(COMPETENCIES)], m))
            + card('1. Career goals', two('Short term goals', 'Intermediate .NET and PostgreSQL through small projects', 'Long term goals', 'Grow into an engineering manager'))
            + card('2. Skills assessment', grid([field('Skill', 'Skill (e.g., React, SQL, Testing)', True), field('Years used', '0', True), '<div class="flex flex-col gap-2"><span class="text-sm font-semibold">Rating</span>' + rating_picker() + '</div>'], 3, m) + row(btn('Add skill', True))
                   + table(['Skill', 'Years used', 'Rating', ''], [['React', '5', stars(5), btn('Remove')], ['SQL', '3', stars(3), btn('Remove')], ['Testing', '2', stars(4), btn('Remove')]], m)
                   + '<p class="text-xs text-zinc-500">Your manager can filter the team by these skills.</p>' + two('Strengths', 'React, TypeScript, UI architecture', 'Areas for improvement', 'Backend and system design'))
            + card('3. Development activities', field('', 'Cloud learning path · two design reviews each quarter'))
            + card('4. Support needed', field('', 'Guidance from senior engineers · time for practice projects'))
            + card('5. Review & progress tracking', field('How progress will be checked', 'Monthly one-to-one, quarterly checkpoint, annual review'))
            + note('↩ <b>When sent back — by Kavita Rao:</b> “Add one measurable development activity.” Update the plan, then sign and submit again.')
            + card('6. Sign-off', grid([field('Employee signature', 'Aarav Mehta · 10 Dec 2026'), field('Manager sign-off', 'Waiting for manager', True)], 2, m) + row(btn('Save draft'), btn('Sign and submit', True)))
            + card('Manager view', '<p class="text-xs text-zinc-500">Shown to the manager. Pick a team member to read and sign their plan.</p>' + field('Whose plan (type to search)', 'Aarav Mehta') + field('Manager note', 'Required when you send the plan back', True) + row(btn('Send back'), btn('Sign as manager', True))))
    return page('Competency Assessment', 'Employee', 'Aarav Mehta', 'Competency Assessment & Development Plan', 'FY 2026-27 · written and signed by you, signed off by your manager.', body, m)


def notifications(m):
    items = [('Goals waiting for your approval', 'Sneha Iyer submitted 2 goals.', '2 hours ago', True), ('Self-appraisal received', 'Aarav Mehta submitted the self-appraisal.', 'Yesterday', True), ('360 feedback received', 'Rohan Verma replied about Aarav Mehta.', '3 days ago', False)]
    rows = ''.join(f'<div class="flex items-start justify-between gap-4 border-b border-zinc-100 pb-3 last:border-0 last:pb-0"><div><div class="text-sm font-semibold">{t}</div><div class="text-sm text-zinc-500">{d}</div><div class="text-xs text-zinc-400">{w}</div></div>{badge("New", "red") if new else ""}</div>' for t, d, w, new in items)
    return page('Notifications', 'Manager', 'Kavita Rao', 'Notifications', 'Opens from the bell. Click one to open its page.', card('2 new', rows, btn('Mark all as read')), m)


# key: (builder, desktop screen id, mobile screen id, file slug)
SCREENS = {
    'goals': (my_goals, '3355ee50d17b4c92b885bc34d71f8f5d', 'bfefea8d9be944569a5e90141ab35092', '01-{}-okrs-goals'),
    'team': (team, '30e0cae8a6a9497f9c8541465275038f', 'f5da5a15a371486ba0cfa6cac9cace2d', '02-{}-team-alignment'),
    'people': (people, 'df71f7c70d1745e88d0752218a576472', '793131c281df4135aaad3b7ef63072b5', '03-{}-people-cycles'),
    'self': (self_review, 'a6b5248158bb4c0ab7a77b635ca29b3b', '2d8d7526fdb44e66a2d293bba7b3d89b', '04-{}-self-review'),
    'manager': (manager_reviews, '6638e8c8e4ac4c90bce08de5badf6671', '34ce192f5e314880a56c7d7f684d8ce4', '05-{}-manager-reviews'),
    'feedback': (feedback, '1bdcf978cb2d408eade88962d7051744', '09542a5aa6644261b347565b963e607b', '06-{}-360-feedback'),
    'calibration': (calibration, 'dc5d186eeae541e2976cd3e353356840', 'ceee6f2f6fcb4cf08e0c894c2dae7f8d', '07-{}-calibration-9box'),
    'compensation': (compensation, 'fd61728abb034b7193ca2cf2ae3360dc', '1a9c45a013ee4e74b4b5ce952d560d2a', '08-{}-compensation-promos'),
    'pip': (pip, '8a154e347c0a4820a51299e981a65b34', '06c931e2d7464c77bfc21fd7bae5b56e', '09-{}-growth-plans-pip'),
    'analytics': (analytics, 'a43d2f7c38e7400c8a25110f566ecc8f', '1161a0b1d21b431eae91401698de14d2', '10-{}-people-analytics'),
    'fbrequest': (feedback_me, 'c61387fa46b84a7ebb8497b188cec2ae', None, '11-{}-feedback'),
    'idp': (idp, '6843f91062664c78b4ab4170393d610f', '886ea721fe2c43438cd13190e3e7989d', '12-{}-idp'),
    'reviewform': (review_form, '304ccc19a60d4297945a0434aecf4432', '1acb3483a4c142e598a2790db658396b', '13-{}-review-form'),
    'notifications': (notifications, '3fc6967ae4c24d07be0cca2c907c09f3', 'ebbeda412dd04f458596f25866909193', '15-{}-notifications'),
}

if __name__ == '__main__':
    os.makedirs('out', exist_ok=True)
    for key, (build, _d, _m, slug) in SCREENS.items():
        for kind, mobile in (('desktop', False), ('mobile', True)):
            open(f'out/{slug.format(kind)}.html', 'w').write(build(mobile))
    print(len(os.listdir('out')), 'files')
